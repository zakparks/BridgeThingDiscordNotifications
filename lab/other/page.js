(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // page/main.ts
  var require_main = __commonJS({
    "page/main.ts"() {
      document.body.insertAdjacentHTML("beforeend", "<p id=keys>keys:</p>");
      addEventListener("keydown", (e) => {
        document.getElementById("keys").textContent += " " + e.key;
      });
    }
  });
  require_main();
})();
