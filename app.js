
document.addEventListener("DOMContentLoaded", () => {
  const $ = id => document.getElementById(id);

  const ids = [
    "profile", "shot", "distance", "club", "shotFactor",
    "wind", "windDir", "windAngle", "elevation", "lieAngle",
    "calibration", "tolerance", "calculate", "reset",
    "powerResult", "windAdj", "elevAdj", "target", "effective",
    "explanation", "imageInput", "preview", "imageStatus",
    "predicted", "actual", "calibrate", "saveCalibration",
    "calibrationStatus", "clearHistory", "history"
  ];

  const missing = ids.filter(id => !$(id));

  if (missing.length) {
    console.error("HTML elements missing:", missing);
    alert("พบ ID ที่ขาดใน HTML: " + missing.join(", "));
    return;
  }

  const HISTORY_KEY = "pangya_ultimate_history_v1";
  const CAL_KEY = "pangya_ultimate_calibration_v1";

  let history = [];
  let lastResult = null;

  function loadHistory() {
    try {
      const data = JSON.parse(
        localStorage.getItem(HISTORY_KEY) || "[]"
      );
      history = Array.isArray(data) ? data : [];
    } catch (error) {
      console.error(error);
      history = [];
    }
  }

  function saveHistory() {
    try {
      localStorage.setItem(
        HISTORY_KEY,
        JSON.stringify(history)
      );
    } catch (error) {
      console.error("Cannot save history:", error);
    }
  }

  function getNumber(id) {
    const value = $(id).value.trim();

    if (value === "") return NaN;

    return Number(value);
  }

  function fmt(value, digits = 2) {
    return Number(value).toFixed(digits);
  }

  function message(text, color = "") {
    $("explanation").textContent = text;
    $("explanation").style.color = color;
  }

  function renderHistory() {
    const box = $("history");
    box.replaceChildren();

    if (history.length === 0) {
      box.textContent = "ยังไม่มีประวัติ";
      return;
    }

    history.slice(0, 20).forEach(item => {
      const row = document.createElement("div");
      row.className = "history-item";

      const title = document.createElement("b");
      title.textContent = `พลังตี ${item.power}%`;

      const detail = document.createElement("div");
      detail.textContent =
        `ระยะ ${item.distance}y | ไม้ ${item.club}y | ` +
        `${item.shot} | ${item.profile}`;

      const date = document.createElement("small");
      date.textContent = item.date;

      row.append(title, detail, date);
      box.appendChild(row);
    });
  }

  function validate() {
    const fields = [
      "distance", "club", "shotFactor", "wind",
      "windAngle", "elevation", "lieAngle",
      "calibration", "tolerance"
    ];

    for (const id of fields) {
      const value = getNumber(id);

      if (!Number.isFinite(value)) {
        throw new Error("กรุณากรอกตัวเลขให้ครบทุกช่อง");
      }
    }

    const distance = getNumber("distance");
    const club = getNumber("club");
    const shotFactor = getNumber("shotFactor");
    const wind = getNumber("wind");
    const angle = getNumber("windAngle");
    const calibration = getNumber("calibration");
    const tolerance = getNumber("tolerance");

    if (distance <= 0) {
      throw new Error("ระยะถึงหลุมต้องมากกว่า 0");
    }

    if (club <= 0 || shotFactor <= 0) {
      throw new Error("ระยะไม้และพลังพื้นฐานต้องมากกว่า 0");
    }

    if (wind < 0) {
      throw new Error("แรงลมต้องไม่ติดลบ");
    }

    if (angle < -180 || angle > 180) {
      throw new Error("มุมลมต้องอยู่ระหว่าง -180 ถึง 180");
    }

    if (calibration < -90 || calibration > 100) {
      throw new Error("ค่าชดเชยต้องอยู่ระหว่าง -90 ถึง 100%");
    }

    if (tolerance < 0) {
      throw new Error("ค่าความคลาดเคลื่อนต้องไม่ติดลบ");
    }

    return {
      distance,
      club,
      shotFactor,
      wind,
      angle,
      elevation: getNumber("elevation"),
      lie: getNumber("lieAngle"),
      calibration,
      tolerance
    };
  }

  function calculate() {
    try {
      const v = validate();

      /*
       * Experimental model:
       * Angle is measured from the line to the hole.
       * windDir determines whether wind is headwind or tailwind.
       * Crosswind contributes only a small configurable estimate.
       *
       * These coefficients are placeholders, not official PangYa physics.
       */

      const radians = v.angle * Math.PI / 180;

      let windSign = 1;

      if ($("windDir").value === "tail") {
        windSign = -1;
      } else if ($("windDir").value === "cross") {
        windSign = 0;
      }

      const windLongitudinal =
        v.wind * Math.cos(radians) * windSign;

      const windAdjustment =
        windLongitudinal * 0.6;

      const crosswindAdjustment =
        $("windDir").value === "cross"
          ? v.wind * Math.abs(Math.sin(radians)) * 0.1
          : 0;

      const totalWindAdjustment =
        windAdjustment + crosswindAdjustment;

      // Experimental elevation conversion.
      const elevationAdjustment =
        v.elevation * 0.1;

      // Experimental lie angle effect.
      const lieAdjustment =
        Math.tan(v.lie * Math.PI / 180) * v.distance * 0.02;

      let effectiveDistance =
        v.distance +
        totalWindAdjustment +
        elevationAdjustment +
        lieAdjustment;

      if ($("shot").value === "putt") {
        // Putt uses the same base model until separately calibrated.
        effectiveDistance = Math.max(0, effectiveDistance);
      }

      const targetPower =
        (effectiveDistance / v.club) *
        v.shotFactor *
        (1 + v.calibration / 100);

      if (!Number.isFinite(targetPower)) {
        throw new Error("ไม่สามารถคำนวณผลลัพธ์ได้");
      }

      const result = {
        power: targetPower,
        wind: totalWindAdjustment,
        elevation: elevationAdjustment,
        target: effectiveDistance,
        effective: v.club,
        tolerance: v.tolerance
      };

      lastResult = result;

      $("powerResult").textContent =
        fmt(result.power) + "%";

      $("windAdj").textContent =
        (result.wind >= 0 ? "+" : "") +
        fmt(result.wind) + " y";

      $("elevAdj").textContent =
        (result.elevation >= 0 ? "+" : "") +
        fmt(result.elevation) + " y";

      $("target").textContent =
        fmt(result.target) + " y";

      $("effective").textContent =
        fmt(result.effective) + " y";

      message(
        `ผลประมาณการ: ${fmt(result.power)}% | ` +
        `ช่วงคลาดเคลื่อนระยะ ±${fmt(v.tolerance)}y`,
        "#a8e6b0"
      );

      history.unshift({
        power: fmt(result.power),
        distance: fmt(v.distance),
        club: fmt(v.club),
        shot: $("shot").value,
        profile: $("profile").value,
        date: new Date().toLocaleString("th-TH")
      });

      history = history.slice(0, 20);

      saveHistory();
      renderHistory();

    } catch (error) {
      message(error.message, "#ff8b8b");
    }
  }

  function reset() {
    $("profile").value = "custom";
    $("shot").value = "normal";
    $("distance").value = 250;
    $("club").value = 230;
    $("shotFactor").value = 100;
    $("wind").value = 3;
    $("windDir").value = "head";
    $("windAngle").value = 0;
    $("elevation").value = 0;
    $("lieAngle").value = 0;
    $("calibration").value = 0;
    $("tolerance").value = 1;

    $("powerResult").textContent = "—";
    $("windAdj").textContent = "—";
    $("elevAdj").textContent = "—";
    $("target").textContent = "—";
    $("effective").textContent = "—";

    lastResult = null;

    message("กรอกค่าจากหน้าจอเกม แล้วกดคำนวณ");
  }

  function calibrate() {
    const predicted = getNumber("predicted");
    const actual = getNumber("actual");

    if (!Number.isFinite(predicted) ||
        !Number.isFinite(actual) ||
        predicted <= 0 ||
        actual < 0) {
      $("calibrationStatus").textContent =
        "กรุณากรอกระยะคาดการณ์และระยะจริงให้ถูกต้อง";
      return;
    }

    /*
     * Positive correction means the model needs more distance.
     * Negative correction means the model needs less distance.
     */
    const correction =
      ((actual - predicted) / predicted) * 100;

    if (correction < -90 || correction > 100) {
      $("calibrationStatus").textContent =
        "ค่าที่ได้อยู่นอกช่วงที่ระบบรองรับ";
      return;
    }

    $("calibration").value = fmt(correction, 2);

    $("calibrationStatus").textContent =
      `ค่าชดเชยที่คำนวณได้: ${fmt(correction)}% ` +
      "กดปุ่มใช้ค่าชดเชยด้านบนเพื่อบันทึก";
  }

  function saveCalibration() {
    const value = getNumber("calibration");

    if (!Number.isFinite(value) ||
        value < -90 ||
        value > 100) {
      $("calibrationStatus").textContent =
        "ค่าชดเชยไม่ถูกต้อง";
      return;
    }

    try {
      localStorage.setItem(CAL_KEY, String(value));
      $("calibrationStatus").textContent =
        `บันทึกค่าชดเชย ${fmt(value)}% แล้ว`;
    } catch (error) {
      $("calibrationStatus").textContent =
        "ไม่สามารถบันทึกข้อมูลในอุปกรณ์นี้ได้";
    }
  }

  function loadCalibration() {
    try {
      const saved = localStorage.getItem(CAL_KEY);

      if (saved !== null) {
        const value = Number(saved);

        if (Number.isFinite(value) &&
            value >= -90 &&
            value <= 100) {
          $("calibration").value = value;
        }
      }
    } catch (error) {
      console.error("Calibration load error:", error);
    }
  }

  function previewImage(event) {
    const file = event.target.files &&
      event.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      $("imageStatus").textContent =
        "กรุณาเลือกไฟล์ภาพเท่านั้น";
      return;
    }

    const reader = new FileReader();

    reader.onload = function () {
      $("preview").src = reader.result;
      $("preview").hidden = false;

      $("imageStatus").textContent =
        "เปิดภาพสำเร็จ — กรุณาอ่านค่าจาก HUD แล้วกรอกข้อมูลด้วยตนเอง";
    };

    reader.onerror = function () {
      $("imageStatus").textContent =
        "ไม่สามารถอ่านไฟล์ภาพได้";
    };

    reader.readAsDataURL(file);
  }

  $("calculate").addEventListener("click", calculate);
  $("reset").addEventListener("click", reset);
  $("calibrate").addEventListener("click", calibrate);
  $("saveCalibration").addEventListener("click", saveCalibration);

  $("clearHistory").addEventListener("click", () => {
    history = [];
    saveHistory();
    renderHistory();
  });

  $("imageInput").addEventListener("change", previewImage);

  loadHistory();
  loadCalibration();
  renderHistory();

  console.log("PANGYA ULTIMATE CALCULATOR READY");
});
