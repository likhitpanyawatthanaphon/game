
document.addEventListener("DOMContentLoaded", () => {
  const $ = id => document.getElementById(id);

  const ids = [
    "profile", "shot", "distance", "club", "shotFactor",
    "wind", "windAngle", "windAngleNumber",
    "elevation", "lieAngle", "calibration", "tolerance",
    "calculate", "reset", "powerResult", "windAdj",
    "elevAdj", "target", "effective", "explanation",
    "imageInput", "preview", "imageStatus", "predicted",
    "actual", "calibrate", "saveCalibration",
    "calibrationStatus", "clearHistory", "history",
    "compassDial", "windNeedle", "windDegreeDisplay",
    "windDirectionText"
  ];

  const missing = ids.filter(id => !$(id));

  if (missing.length) {
    console.error("Missing HTML IDs:", missing);
    alert("พบองค์ประกอบ HTML ที่ขาด: " + missing.join(", "));
    return;
  }

  const HISTORY_KEY = "pangya_history_v2";
  const CAL_KEY = "pangya_calibration_v2";

  let history = [];
  let lastResult = null;
  let dragging = false;

  function number(id) {
    return Number($(id).value);
  }

  function fmt(value) {
    return Number(value).toFixed(2);
  }

  function setMessage(text, color = "#526b73") {
    $("explanation").textContent = text;
    $("explanation").style.color = color;
  }

  // -------------------------
  // WIND COMPASS
  // -------------------------

  function normalizeAngle(value) {
    return ((value % 360) + 360) % 360;
  }

  function directionName(angle) {
    if (angle < 22.5 || angle >= 337.5)
      return "ลมพัดไปทางหลุม";

    if (angle < 67.5) return "ลมเฉียงขวา";
    if (angle < 112.5) return "ลมขวางจากด้านข้าง";
    if (angle < 157.5) return "ลมเฉียงต้าน";

    if (angle < 202.5)
      return "ลมพัดสวนทางหลุม";

    if (angle < 247.5) return "ลมเฉียงต้านอีกด้าน";
    if (angle < 292.5) return "ลมขวางจากอีกด้าน";

    return "ลมเฉียงขวาอีกด้าน";
  }

  function updateCompass(value) {
    const angle = normalizeAngle(Number(value) || 0);

    $("windAngle").value = Math.round(angle);
    $("windAngleNumber").value = Math.round(angle);

    $("windNeedle").style.transform =
      `rotate(${angle}deg)`;

    $("windDegreeDisplay").textContent =
      Math.round(angle) + "°";

    $("windDirectionText").textContent =
      directionName(angle);
  }

  function angleFromPointer(event) {
    const rect = $("compassDial").getBoundingClientRect();

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const dx = event.clientX - centerX;
    const dy = event.clientY - centerY;

    const angle = Math.atan2(dx, -dy) * 180 / Math.PI;

    return normalizeAngle(Math.round(angle));
  }

  $("compassDial").addEventListener("pointerdown", event => {
    dragging = true;

    $("compassDial").setPointerCapture(event.pointerId);
    updateCompass(angleFromPointer(event));
  });

  $("compassDial").addEventListener("pointermove", event => {
    if (!dragging) return;
    updateCompass(angleFromPointer(event));
  });

  $("compassDial").addEventListener("pointerup", () => {
    dragging = false;
  });

  $("compassDial").addEventListener("pointercancel", () => {
    dragging = false;
  });

  $("windAngle").addEventListener("input", event => {
    updateCompass(event.target.value);
  });

  $("windAngleNumber").addEventListener("input", event => {
    const value = Number(event.target.value);

    if (Number.isFinite(value) &&
        value >= 0 && value <= 359) {
      updateCompass(value);
    }
  });

  $("windAngleNumber").addEventListener("change", () => {
    const value = number("windAngleNumber");

    if (!Number.isFinite(value) ||
        value < 0 || value > 359) {
      updateCompass(0);
    } else {
      updateCompass(value);
    }
  });

  // -------------------------
  // HISTORY
  // -------------------------

  function loadHistory() {
    try {
      const saved = JSON.parse(
        localStorage.getItem(HISTORY_KEY) || "[]"
      );

      history = Array.isArray(saved) ? saved : [];
    } catch {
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
      console.error("History save error:", error);
    }
  }

  function renderHistory() {
    const box = $("history");
    box.replaceChildren();

    if (!history.length) {
      box.textContent = "ยังไม่มีประวัติ";
      return;
    }

    history.slice(0, 20).forEach(item => {
      const row = document.createElement("div");
      row.className = "history-row";

      const title = document.createElement("b");
      title.textContent = `พลังตี ${item.power}%`;

      const detail = document.createElement("div");
      detail.textContent =
        `ระยะ ${item.distance}y | ไม้ ${item.club}y | ` +
        `ลม ${item.wind} m/s | ${item.angle}°`;

      const date = document.createElement("small");
      date.textContent = item.date;

      row.append(title, detail, date);
      box.appendChild(row);
    });
  }

  // -------------------------
  // VALIDATION
  // -------------------------

  function readInputs() {
    const data = {
      distance: number("distance"),
      club: number("club"),
      shotFactor: number("shotFactor"),
      wind: number("wind"),
      angle: number("windAngle"),
      elevation: number("elevation"),
      lie: number("lieAngle"),
      calibration: number("calibration"),
      tolerance: number("tolerance")
    };

    for (const [key, value] of Object.entries(data)) {
      if (!Number.isFinite(value)) {
        throw new Error("กรุณากรอกข้อมูลตัวเลขให้ครบ");
      }
    }

    if (data.distance <= 0 || data.club <= 0 ||
        data.shotFactor <= 0) {
      throw new Error(
        "ระยะหลุม ระยะไม้ และพลังพื้นฐานต้องมากกว่า 0"
      );
    }

    if (data.wind < 0) {
      throw new Error("แรงลมต้องไม่ติดลบ");
    }

    if (data.angle < 0 || data.angle > 359) {
      throw new Error("องศาลมต้องอยู่ระหว่าง 0–359");
    }

    if (data.calibration < -90 ||
        data.calibration > 100) {
      throw new Error("ค่าชดเชยต้องอยู่ระหว่าง -90 ถึง 100%");
    }

    if (data.tolerance < 0) {
      throw new Error("ค่าความคลาดเคลื่อนต้องไม่ติดลบ");
    }

    return data;
  }

  // -------------------------
  // CALCULATION
  // -------------------------

  function calculate() {
    try {
      const v = readInputs();

      const radians = v.angle * Math.PI / 180;

      /*
       * Experimental model.
       * 0 degrees = tailwind.
       * 180 degrees = headwind.
       * 90 and 270 degrees = crosswind.
       *
       * Coefficient 0.6 is a placeholder,
       * not an official PangYa game formula.
       */

      const windAdjustment =
        -v.wind * Math.cos(radians) * 0.6;

      const crosswind =
        v.wind * Math.sin(radians);

      // Experimental elevation model.
      const elevationAdjustment =
        v.elevation * 0.1;

      // Experimental lie angle model.
      const lieAdjustment =
        Math.tan(v.lie * Math.PI / 180) *
        v.distance * 0.02;

      const target =
        v.distance +
        windAdjustment +
        elevationAdjustment +
        lieAdjustment;

      const correctedDistance =
        target * (1 + v.calibration / 100);

      const power =
        (correctedDistance / v.club) *
        v.shotFactor;

      if (!Number.isFinite(power) || power < 0) {
        throw new Error("ผลคำนวณไม่ถูกต้อง");
      }

      lastResult = {
        power,
        target,
        windAdjustment,
        elevationAdjustment,
        crosswind
      };

      $("powerResult").textContent =
        fmt(power) + "%";

      $("windAdj").textContent =
        (windAdjustment >= 0 ? "+" : "") +
        fmt(windAdjustment) + " y";

      $("elevAdj").textContent =
        (elevationAdjustment >= 0 ? "+" : "") +
        fmt(elevationAdjustment) + " y";

      $("target").textContent =
        fmt(target) + " y";

      $("effective").textContent =
        fmt(v.club) + " y";

      setMessage(
        `ทิศลม ${v.angle}° | ` +
        `${directionName(v.angle)} | ` +
        `องค์ประกอบลมขวาง ${fmt(crosswind)} m/s`,
        "#087e72"
      );

      history.unshift({
        power: fmt(power),
        distance: fmt(v.distance),
        club: fmt(v.club),
        wind: fmt(v.wind),
        angle: v.angle,
        date: new Date().toLocaleString("th-TH")
      });

      history = history.slice(0, 20);
      saveHistory();
      renderHistory();

    } catch (error) {
      setMessage(error.message, "#c0392b");
    }
  }

  // -------------------------
  // RESET
  // -------------------------

  function reset() {
    $("profile").value = "custom";
    $("shot").value = "normal";
    $("distance").value = 250;
    $("club").value = 230;
    $("shotFactor").value = 100;
    $("wind").value = 3;
    $("elevation").value = 0;
    $("lieAngle").value = 0;
    $("calibration").value = 0;
    $("tolerance").value = 1;

    updateCompass(0);

    $("powerResult").textContent = "—";
    $("windAdj").textContent = "—";
    $("elevAdj").textContent = "—";
    $("target").textContent = "—";
    $("effective").textContent = "—";

    lastResult = null;

    setMessage("กรอกค่าจากหน้าจอเกม แล้วกดคำนวณ");
  }

  // -------------------------
  // CALIBRATION
  // -------------------------

  function calibrate() {
    const predicted = number("predicted");
    const actual = number("actual");

    if (!Number.isFinite(predicted) ||
        !Number.isFinite(actual) ||
        predicted <= 0 || actual < 0) {
      $("calibrationStatus").textContent =
        "กรุณากรอกระยะคาดการณ์และระยะจริงให้ถูกต้อง";
      return;
    }

    const correction =
      ((actual - predicted) / predicted) * 100;

    if (correction < -90 || correction > 100) {
      $("calibrationStatus").textContent =
        "ค่าชดเชยอยู่นอกช่วงที่รองรับ";
      return;
    }

    $("calibration").value = fmt(correction);

    $("calibrationStatus").textContent =
      `ค่าชดเชยที่คำนวณได้ ${fmt(correction)}% ` +
      "กดใช้ค่าชดเชยด้านบนเพื่อบันทึก";
  }

  function saveCalibration() {
    const value = number("calibration");

    if (!Number.isFinite(value) ||
        value < -90 || value > 100) {
      $("calibrationStatus").textContent =
        "ค่าชดเชยไม่ถูกต้อง";
      return;
    }

    try {
      localStorage.setItem(CAL_KEY, String(value));

      $("calibrationStatus").textContent =
        `บันทึกค่าชดเชย ${fmt(value)}% แล้ว`;
    } catch {
      $("calibrationStatus").textContent =
        "ไม่สามารถบันทึกข้อมูลได้";
    }
  }

  function loadCalibration() {
    try {
      const saved = localStorage.getItem(CAL_KEY);

      if (saved !== null) {
        const value = Number(saved);

        if (Number.isFinite(value) &&
            value >= -90 && value <= 100) {
          $("calibration").value = value;
        }
      }
    } catch (error) {
      console.error(error);
    }
  }

  // -------------------------
  // IMAGE PREVIEW
  // -------------------------

  $("imageInput").addEventListener("change", event => {
    const file = event.target.files[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      $("imageStatus").textContent =
        "กรุณาเลือกไฟล์ภาพเท่านั้น";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      $("preview").src = reader.result;
      $("preview").hidden = false;

      $("imageStatus").textContent =
        "เปิดภาพสำเร็จ — ระบบยังไม่มี OCR อัตโนมัติ";
    };

    reader.onerror = () => {
      $("imageStatus").textContent =
        "ไม่สามารถอ่านภาพได้";
    };

    reader.readAsDataURL(file);
  });

  // -------------------------
  // BUTTON EVENTS
  // -------------------------

  $("calculate").addEventListener("click", calculate);
  $("reset").addEventListener("click", reset);
  $("calibrate").addEventListener("click", calibrate);
  $("saveCalibration").addEventListener("click", saveCalibration);

  $("clearHistory").addEventListener("click", () => {
    history = [];
    saveHistory();
    renderHistory();
  });

  // -------------------------
  // START
  // -------------------------

  loadHistory();
  loadCalibration();
  updateCompass(0);
  renderHistory();

  console.log("PANGYA ULTIMATE CALCULATOR READY");
});
