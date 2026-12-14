(() => {
  const button = document.querySelector("#shuffle-example");
  const demo = button.closest(".demo-board");
  const sample = document.querySelector("#sample-sentence");
  const cards = [...demo.querySelectorAll("[data-card]")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const examples = [
    ["A dramatic pigeon", "is hosting a talent show", "at the dentist"],
    ["My next-door neighbor", "is teaching salsa", "inside a snow globe"],
    ["Two raccoons", "are interviewing an octopus", "at a wedding"],
    ["A tiny dinosaur", "is selling invisible hats", "on a moving staircase"],
    ["The moon", "is eating a birthday cake", "in an empty car park"],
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
      sample.textContent = `“${example.join(" ")}.”`;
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
