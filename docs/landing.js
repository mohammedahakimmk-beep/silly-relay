(() => {
  const button = document.querySelector("#shuffle-example");
  const demo = button.closest(".demo-board");
  const sample = document.querySelector("#sample-sentence");
  const cards = [...demo.querySelectorAll("[data-card]")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const examples = [
    ["Timmy", "pooped", "school"],
    ["Maya", "taught ducks yoga", "camp"],
    ["Zara", "played chess with a pigeon", "home"],
    ["Jules", "got promoted to goblin", "work"],
    ["Nico", "taught socks to dance", "daycare"],
  ];

  let current = 0;
  let shuffling = false;
  function fillCards(example) {
    cards.forEach((card, index) => {
      card.textContent = example[index];
    });
  }

  button.addEventListener("click", () => {
    if (shuffling) return;
    shuffling = true;
    button.setAttribute("aria-disabled", "true");

    const next = (current + 1 + Math.floor(Math.random() * (examples.length - 1))) % examples.length;
    const finish = () => {
      current = next;
      const example = examples[current];
      fillCards(example);
      const [name, action, place] = example;
      sample.textContent = `“${name} ${action} at ${place}.”`;
      demo.classList.remove("is-shuffling");
      button.removeAttribute("aria-disabled");
      shuffling = false;
    };

    if (reducedMotion.matches) {
      finish();
      return;
    }

    demo.classList.add("is-shuffling");
    let frame = 0;
    const timer = setInterval(() => {
      frame += 1;
      if (frame === 6) {
        clearInterval(timer);
        finish();
        return;
      }
      fillCards(examples[(current + frame) % examples.length]);
    }, 80);
  });
})();
