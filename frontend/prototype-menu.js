(() => {
  const button = document.getElementById("prototypeMenuButton");
  const menu = document.getElementById("prototypeMenu");
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    const open = menu.hidden;
    menu.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("click", () => {
    menu.hidden = true;
    button.setAttribute("aria-expanded", "false");
  });
  menu.addEventListener("click", (event) => event.stopPropagation());
})();
