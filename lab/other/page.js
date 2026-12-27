// Records every press and tap that reaches this app, on the earliest listeners an ordinary page would use.
for (const type of ['keydown', 'keyup', 'click', 'pointerdown', 'touchstart']) {
  document.addEventListener(type, (e) => (document.getElementById('seen').textContent += ` ${type}:${e.key ?? ''}`))
}
