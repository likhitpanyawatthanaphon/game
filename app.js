
const $ = id => document.getElementById(id);

const fields = [
  "profile", "shot", "distance", "club",
  "shotFactor", "wind", "windDir", "windAngle",
  "elevation", "lieAngle", "calibration", "tolerance"
];

const defaults = {
  profile: "custom",
  shot: "normal",
  distance: 250,
  club: 230,
  shotFactor: 100,
  wind: 3,
  windDir: "head",
  windAngle: 0,
  elevation: 0,
  lieAngle: 0,
  calibration: 0,
  tolerance: 1
};

const num = id => Number($(id).value);

const fmt = n =>
  `${n >= 0 ? "+" : ""}${n.toFixed(2)} y`;

let history = JSON.parse(
  localStorage.getItem("pangyaHistory") || "[]"
);

// ===================================
// MAIN CALCULATION
// ===================================

function calculate() {

  const distance = num("distance");
  const club = num("club");
  const shotFactor = num("shotFactor");

  const wind = num("wind");
  const angle = num("windAngle");
  const elevation = num("elevation");

  const calibration = num("calibration");
  const lie = num("lieAngle");

  if (
    !(distance > 0) ||
    !(club > 0) ||
    !(shotFactor > 0)
  ) {
    $("explanation").textContent =
      "กรุณากรอกระยะหลุม ระยะไม้ และพลังพื้นฐานให้มากกว่า 0";
    return;
  }

  // แบบจำลองลมเบื้องต้น
  const radians = angle * Math.PI / 180;

  let alongWind = wind * Math.cos(radians);

  if ($("windDir").value === "head") {
    alongWind = -Math.abs(alongWind);
  }

  if ($("windDir").value === "tail") {
    alongWind = Math.abs(alongWind);
  }

  if ($("windDir").value === "cross") {
    alongWind = 0;
  }

  // ค่าสัมประสิทธิ์เป็นค่าเริ่มต้น
  // ไม่ใช่สูตรทางการของเกม

  const windCoefficient =
    $("shot").value === "putt" ? 0.15 : 1.6;

  const windAdj =
    alongWind * windCoefficient;

  // ชดเชยระดับความสูง

  const elevationCoefficient =
    $("shot").value === "putt" ? 0.25 : 1.0;

  const elevAdj =
    -elevation * elevationCoefficient;

  // ชดเชยมุมพื้น

  const lieAdj =
    Math.sin(lie * Math.PI / 180) *
    Math.min(distance, club) * 0.04;

  // ระยะเป้าหมายหลังปรับ

  const target =
    distance - windAdj - elevAdj - lieAdj;

  // ระยะไม้หลังปรับค่าชดเชย

  const effective =
    club *
    (shotFactor / 100) *
    (1 + calibration / 100);

  // คำนวณเปอร์เซ็นต์พลังตี

  const power =
    target / effective * 100;

  // แสดงผล

  $("powerResult").textContent =
    `${power.toFixed(1)}%`;

  $("windAdj").textContent =
    fmt(windAdj);

  $("elevAdj").textContent =
    fmt(elevAdj);

  $("target").textContent =
    `${target.toFixed(2)} y`;

  $("effective").textContent =
    `${effective.toFixed(2)} y`;

  const tolerance = num("tolerance");

  let message;

  if (power > 100) {
    message =
      "เกิน 100% ของระยะไม้ที่ระบุ อาจต้องเลือกไม้หรือท่าตีอื่น";
  } else if (power < 0) {
    message =
      "ค่าติดลบ กรุณาตรวจสอบทิศลมและระดับความสูง";
  } else {
    const margin =
      tolerance / effective * 100;

    message =
      `ช่วงพลังตีเป้าหมายประมาณ ${
        Math.max(0, power - margin).toFixed(1)
      }–${
        (power + margin).toFixed(1)
      }%`;
  }

  $("explanation").textContent =
    `${message}. แบบจำลองนี้ใช้ค่าลม ${windAdj.toFixed(2)}y, ` +
    `ความสูง ${elevAdj.toFixed(2)}y และพื้น ${lieAdj.toFixed(2)}y; ` +
    `ช็อต ${$("shot").selectedOptions[0].text}`;

  // บันทึกประวัติ

  const record = {
    time: new Date().toLocaleString(),
    profile: $("profile").value,
    shot: $("shot").value,
    distance: distance,
    power: power.toFixed(1)
  };

  history.unshift(record);

  history = history.slice(0, 12);

  localStorage.setItem(
    "pangyaHistory",
    JSON.stringify(history)
  );

  renderHistory();
}

// ===================================
// HISTORY
// ===================================

function renderHistory() {

  $("history").innerHTML = history.length
    ? history.map(x => `
      <div class="history-row">
        ${escapeHtml(x.time)}
        · ${escapeHtml(x.profile)}
        / ${escapeHtml(x.shot)}
        · ${x.distance}y
        → <b>${x.power}%</b>
      </div>
    `).join("")
    : "ยังไม่มีประวัติ";
}

// ป้องกันข้อความ HTML ที่มาจากข้อมูลประวัติ

function escapeHtml(s) {

  return String(s).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

// ===================================
// BUTTON EVENTS
// ===================================

$("calculate").addEventListener(
  "click",
  calculate
);

// คืนค่าเริ่มต้น

$("reset").addEventListener("click", () => {

  fields.forEach(k => {
    $(k).value = defaults[k];
  });

  $("powerResult").textContent = "—";

  [
    "windAdj",
    "elevAdj",
    "target",
    "effective"
  ].forEach(k => {
    $(k).textContent = "—";
  });

  $("explanation").textContent =
    "กรอกค่าจากหน้าจอเกม แล้วกดคำนวณ";
});

// ===================================
// CALIBRATION
// ===================================

$("calibrate").addEventListener("click", () => {

  const predicted = num("predicted");
  const actual = num("actual");

  if (!(predicted > 0 && actual > 0)) {

    $("calibrationStatus").textContent =
      "กรุณากรอกค่าคาดการณ์และค่าจริงที่มากกว่า 0";

    return;
  }

  const correction =
    (actual / predicted - 1) * 100;

  $("calibration").value =
    correction.toFixed(2);

  $("calibrationStatus").textContent =
    `ค่าชดเชยที่คำนวณได้: ${correction.toFixed(2)}% ` +
    "(จากตัวอย่างหนึ่งครั้ง ควรทดสอบซ้ำหลายช็อต)";
});

// ใช้ค่าชดเชย

$("saveCalibration").addEventListener("click", () => {

  $("calibrationStatus").textContent =
    `ตั้งค่าชดเชย ${num("calibration").toFixed(2)}% แล้ว ` +
    "กดคำนวณช็อตเพื่อใช้ค่าใหม่";
});

// ===================================
// CLEAR HISTORY
// ===================================

$("clearHistory").addEventListener("click", () => {

  history = [];

  localStorage.removeItem("pangyaHistory");

  renderHistory();
});

// ===================================
// IMAGE PREVIEW
// ===================================

$("imageInput").addEventListener("change", e => {

  const file = e.target.files[0];

  if (!file) return;

  if (!file.type.startsWith("image/")) {

    $("imageStatus").textContent =
      "ไฟล์ที่เลือกไม่ใช่รูปภาพ";

    return;
  }

  const reader = new FileReader();

  reader.onload = () => {

    $("preview").src = reader.result;

    $("preview").hidden = false;

    $("imageStatus").textContent =
      `โหลดภาพแล้ว: ${file.name} · โปรดอ่านค่าจาก HUD และกรอกช่องคำนวณด้วยตนเอง`;
  };

  reader.readAsDataURL(file);
});

// ===================================
// INITIALIZE
// ===================================

renderHistory();
