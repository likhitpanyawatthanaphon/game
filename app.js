
(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  // ระยะพื้นฐานตัวอย่างของไม้แต่ละเบอร์
  const CLUBS = [
    ["1W", 230],
    ["2W", 220],
    ["3W", 210],
    ["2I", 190],
    ["3I", 180],
    ["4I", 170],
    ["5I", 160],
    ["6I", 150],
    ["7I", 140],
    ["8I", 130],
    ["9I", 120],
    ["PW", 110],
    ["SW", 100],
    ["PT", 35]
  ];

  // ค่าสัมประสิทธิ์แบบจำลองเริ่มต้น
  // ต้องปรับเทียบกับผลตีจริงของ PangYa Thailand
  const WIND_FACTOR = 0.60;
  const ELEVATION_FACTOR = 0.10;
  const CROSSWIND_FACTOR = 0.35;

  const STORE_CLUBS = "pangya_ultimate_club_distances_v2";
  const STORE_HISTORY = "pangya_ultimate_history_v2";

  let lastCalculation = null;

  const defaults = Object.fromEntries(
    CLUBS.map(([name, distance]) => [name, distance])
  );

  let clubDistances = loadObject(STORE_CLUBS, defaults);

  function loadObject(key, fallback) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key));

      return parsed && typeof parsed === "object"
        ? { ...fallback, ...parsed }
        : { ...fallback };

    } catch (_) {
      return { ...fallback };
    }
  }

  function safeNumber(id) {
    const el = $(id);

    if (!el) return NaN;

    return Number(el.value);
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function fmt(n, digits = 1) {
    return Number(n).toFixed(digits);
  }

  function angleMeaning(a) {
    if (a <= 22 || a >= 338) {
      return "ลมส่งไปทางหลุม";
    }

    if (a >= 158 && a <= 202) {
      return "ลมต้านจากทางหลุม";
    }

    if (a >= 68 && a <= 112) {
      return "ลมขวางจากด้านขวา";
    }

    if (a >= 248 && a <= 292) {
      return "ลมขวางจากด้านซ้าย";
    }

    return "ลมเฉียง";
  }

  // ควบคุมองศาลมทุกช่องพร้อมกัน
  function setAngle(value) {
    const a = clamp(Math.round(Number(value) || 0), 0, 359);

    $("windAngle").value = a;
    $("windAngleNumber").value = a;

    $("degreeValue").textContent = a + "°";
    $("windMeaning").textContent = angleMeaning(a);

    $("needle").style.transform = `rotate(${a}deg)`;

    $("compass").setAttribute(
      "aria-valuenow",
      String(a)
    );
  }

  // สร้างช่องตั้งค่าระยะไม้
  function renderClubSettings() {
    $("clubSettings").innerHTML = CLUBS.map(([name]) => `
      <label>
        ${name} ระยะ 100% (y)
        <input
          type="number"
          min="1"
          max="999"
          step="0.1"
          data-club="${name}"
          value="${Number(clubDistances[name])}"
        >
      </label>
    `).join("");
  }

  // ระบบคำนวณหลัก
  function calculate(save = true) {
    const distance = safeNumber("distance");
    const elevation = safeNumber("elevation");
    const wind = safeNumber("wind");
    const angle = safeNumber("windAngleNumber");

    const error = $("error");

    error.textContent = "";

    if (
      ![distance, elevation, wind, angle].every(Number.isFinite) ||
      distance <= 0 ||
      wind < 0 ||
      angle < 0 ||
      angle > 359
    ) {
      error.textContent =
        "กรุณากรอกระยะมากกว่า 0 ระดับหลุมเป็นบวก/ลบ แรงลมไม่ติดลบ และองศา 0–359";

      return;
    }

    /*
      นิยามองศาลม:

      0°   = ลมพัดตามแนวไปหลุม (ลมส่ง)
      90°  = ลมขวางจากด้านขวา
      180° = ลมพัดสวนทางไปหลุม (ลมต้าน)
      270° = ลมขวางจากด้านซ้าย
    */

    const rad = angle * Math.PI / 180;

    // องค์ประกอบลมตามแนวไปหลุม
    const alongWind = wind * Math.cos(rad) * WIND_FACTOR;

    // ลมส่งลดระยะที่ต้องตี
    // ลมต้านเพิ่มระยะที่ต้องตี
    const windCorrection = -alongWind;

    // ชดเชยระดับความสูง
    const elevationCorrection =
      elevation * ELEVATION_FACTOR;

    // ระยะเป้าหมายหลังชดเชย
    const effective = Math.max(
      0,
      distance + windCorrection + elevationCorrection
    );

    // องค์ประกอบลมขวาง
    const cross = wind * Math.sin(rad);

    // ค่าประมาณผลลมขวาง
    const crossDrift = cross * CROSSWIND_FACTOR;

    // คำนวณกำลังตีแยกทุกไม้
    const rows = CLUBS.map(([name]) => {
      const max = Number(clubDistances[name]);

      const power = effective / max * 100;

      return {
        name,
        max,
        power
      };
    });

    // เลือกไม้ที่ใช้กำลังประมาณ 85–100%
    const feasible = rows
      .filter(r => r.power >= 85 && r.power <= 100)
      .sort((a, b) => a.power - b.power);

    const best = feasible[0] ||
      rows
        .filter(r => r.power <= 100)
        .sort((a, b) => b.power - a.power)[0] ||
      rows
        .slice()
        .sort((a, b) => a.power - b.power)[0];

    // แสดงผลการคำนวณ
    $("effectiveDistance").textContent =
      fmt(effective);

    $("windAdjust").textContent =
      (windCorrection > 0 ? "+" : "") +
      fmt(windCorrection);

    $("elevAdjust").textContent =
      (elevationCorrection > 0 ? "+" : "") +
      fmt(elevationCorrection);

    $("crosswind").textContent =
      fmt(cross);

    $("recommendedClub").textContent =
      best ? best.name : "—";

    $("recommendedPower").textContent =
      best
        ? `กำลังประมาณ ${fmt(best.power)}% • ระยะพื้นฐาน ${fmt(best.max)} y`
        : "ไม่พบไม้";

    $("resultStatus").textContent =
      "คำนวณแล้ว";

    // ตารางเปรียบเทียบไม้ทุกเบอร์
    $("clubRows").innerHTML = rows.map(r => {
      let status;

      if (r.power > 100) {
        status = '<span class="pill over">เกินระยะ 100%</span>';
      } else if (r.power >= 85) {
        status = '<span class="pill good">ช่วงกำลังแนะนำ</span>';
      } else {
        status = '<span class="pill">กำลังต่ำ</span>';
      }

      return `
        <tr class="${best && best.name === r.name ? "best" : ""}">
          <td>${r.name}</td>
          <td>${fmt(r.max)}</td>
          <td>${fmt(r.power)}%</td>
          <td>${status}</td>
        </tr>
      `;
    }).join("");

    lastCalculation = {
      distance,
      elevation,
      wind,
      angle,
      effective,
      best
    };

    if (save) {
      addHistory(lastCalculation);
    }
  }

  // บันทึกประวัติ
  function addHistory(item) {
    try {
      const history = JSON.parse(
        localStorage.getItem(STORE_HISTORY) || "[]"
      );

      history.unshift({
        ...item,
        time: new Date().toLocaleString("th-TH")
      });

      localStorage.setItem(
        STORE_HISTORY,
        JSON.stringify(history.slice(0, 12))
      );

      renderHistory();

    } catch (_) {
      $("history").innerHTML =
        '<p class="empty">อุปกรณ์ไม่อนุญาตให้บันทึกประวัติ</p>';
    }
  }

  // แสดงประวัติ
  function renderHistory() {
    let history = [];

    try {
      history = JSON.parse(
        localStorage.getItem(STORE_HISTORY) || "[]"
      );
    } catch (_) {}

    $("history").innerHTML = history.length
      ? history.map(h => `
        <div class="history-item">
          <b>
            ${h.best ? h.best.name : "—"}
            • ${h.best ? fmt(h.best.power) : "—"}%
          </b>

          — ระยะ ${fmt(h.distance)}y,
          ระดับ ${fmt(h.elevation)}m,
          ลม ${fmt(h.wind)} ที่ ${h.angle}°

          <small>
            ${h.time || ""}
            • ระยะชดเชย ${fmt(h.effective)}y
          </small>
        </div>
      `).join("")
      : '<p class="empty">ประวัติการคำนวณจะแสดงที่นี่</p>';
  }

  // ล้างค่าหน้าคำนวณ
  function reset() {
    $("distance").value = 230;
    $("elevation").value = 0;
    $("wind").value = 0;

    setAngle(0);

    $("error").textContent = "";

    $("effectiveDistance").textContent = "—";
    $("windAdjust").textContent = "—";
    $("elevAdjust").textContent = "—";
    $("crosswind").textContent = "—";

    $("recommendedClub").textContent = "—";

    $("recommendedPower").textContent =
      "กรอกข้อมูลเพื่อเริ่มคำนวณ";

    $("resultStatus").textContent = "รอข้อมูล";

    $("clubRows").innerHTML =
      '<tr><td colspan="4" class="empty">ยังไม่มีผลคำนวณ</td></tr>';

    lastCalculation = null;
  }

  // หาตำแหน่งนิ้วบนเข็มทิศแล้วแปลงเป็นองศา
  function angleFromEvent(event) {
    const rect = $("compass").getBoundingClientRect();

    const dx =
      event.clientX - (rect.left + rect.width / 2);

    const dy =
      event.clientY - (rect.top + rect.height / 2);

    return (
      Math.round(Math.atan2(dx, -dy) * 180 / Math.PI) + 360
    ) % 360;
  }

  // เริ่มทำงานหลังหน้าเว็บโหลดเสร็จ
  document.addEventListener("DOMContentLoaded", () => {

    renderClubSettings();
    renderHistory();
    setAngle(0);

    // ปุ่มคำนวณ
    $("calculate").addEventListener("click", () => {
      calculate(true);
    });

    // ปุ่มล้างค่า
    $("reset").addEventListener("click", reset);

    // แถบเลื่อนองศาลม
    $("windAngle").addEventListener("input", event => {
      setAngle(event.target.value);
    });

    // ช่องกรอกองศาลม
    $("windAngleNumber").addEventListener("input", event => {
      if (event.target.value !== "") {
        setAngle(event.target.value);
      }
    });

    // ระบบหมุนเข็มทิศด้วยการสัมผัส
    const compass = $("compass");

    let dragging = false;

    compass.addEventListener("pointerdown", event => {
      dragging = true;

      compass.setPointerCapture(event.pointerId);

      setAngle(angleFromEvent(event));

      event.preventDefault();
    });

    compass.addEventListener("pointermove", event => {
      if (dragging) {
        setAngle(angleFromEvent(event));
      }
    });

    compass.addEventListener("pointerup", () => {
      dragging = false;
    });

    compass.addEventListener("pointercancel", () => {
      dragging = false;
    });

    // รองรับการปรับองศาด้วยคีย์บอร์ด
    compass.addEventListener("keydown", event => {
      const a = safeNumber("windAngleNumber");

      if (
        event.key === "ArrowRight" ||
        event.key === "ArrowUp"
      ) {
        setAngle((a + 1) % 360);
        event.preventDefault();
      }

      if (
        event.key === "ArrowLeft" ||
        event.key === "ArrowDown"
      ) {
        setAngle((a + 359) % 360);
        event.preventDefault();
      }
    });

    // บันทึกระยะไม้
    $("saveClubs").addEventListener("click", () => {
      const updated = {};
      let valid = true;

      document.querySelectorAll("[data-club]").forEach(input => {
        const value = Number(input.value);

        if (
          !Number.isFinite(value) ||
          value <= 0 ||
          value > 999
        ) {
          valid = false;
        }

        updated[input.dataset.club] = value;
      });

      if (!valid) {
        $("settingsStatus").textContent =
          "กรุณาใส่ระยะไม้ทุกช่องเป็นตัวเลขมากกว่า 0";

        return;
      }

      clubDistances = updated;

      try {
        localStorage.setItem(
          STORE_CLUBS,
          JSON.stringify(clubDistances)
        );

        $("settingsStatus").textContent =
          "บันทึกระยะไม้แล้ว";

      } catch (_) {
        $("settingsStatus").textContent =
          "บันทึกในอุปกรณ์ไม่ได้ แต่ค่าที่กรอกยังแสดงอยู่";
      }

      if (lastCalculation) {
        calculate(false);
      }
    });

    // คืนค่าระยะไม้เริ่มต้น
    $("restoreClubs").addEventListener("click", () => {
      clubDistances = { ...defaults };

      renderClubSettings();

      try {
        localStorage.removeItem(STORE_CLUBS);
      } catch (_) {}

      $("settingsStatus").textContent =
        "คืนค่าตัวอย่างเริ่มต้นแล้ว";

      if (lastCalculation) {
        calculate(false);
      }
    });

    // ล้างประวัติ
    $("clearHistory").addEventListener("click", () => {
      try {
        localStorage.removeItem(STORE_HISTORY);
      } catch (_) {}

      renderHistory();
    });

  });

})();
