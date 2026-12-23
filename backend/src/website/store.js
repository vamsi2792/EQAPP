// Storefront: shows what is for sale, signs the player in with their EarthQuest account,
// and sends them to Stripe to pay. Text from the server is always set with textContent.
(function () {
  const TOKEN_KEY = "eqStoreToken";
  const NAME_KEY = "eqStoreName";

  const $ = (id) => document.getElementById(id);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const getToken = () => sessionStorage.getItem(TOKEN_KEY);

  function say(text, isError) {
    const box = $("message");
    box.textContent = text || "";
    box.className = "message" + (isError ? " error" : "");
  }

  function showSignedIn() {
    const token = getToken();
    $("signin").hidden = Boolean(token);
    $("signedin").hidden = !token;
    $("who").textContent = sessionStorage.getItem(NAME_KEY) || "your account";
  }

  function signOut() {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(NAME_KEY);
    showSignedIn();
  }

  async function signIn(event) {
    event.preventDefault();
    say("Signing in...");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: $("email").value.trim(), password: $("password").value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return say(data.message || "Could not sign in", true);

      sessionStorage.setItem(TOKEN_KEY, data.token);
      sessionStorage.setItem(NAME_KEY, data.user.username || data.user.firstName || data.user.email);
      $("password").value = "";
      showSignedIn();
      say("");
    } catch {
      say("Cannot reach the server. Check your connection.", true);
    }
  }

  async function buy(body, button) {
    if (!getToken()) {
      say("Please sign in first, then press Buy again.", true);
      $("email").focus();
      return;
    }
    button.disabled = true;
    say("Opening checkout...");
    try {
      const res = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + getToken() },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        signOut();
        say("Your sign-in expired. Please sign in again.", true);
      } else if (!res.ok) {
        say(data.message || "Could not start checkout", true);
      } else if (typeof data.url === "string" && data.url.startsWith("https://")) {
        window.location.href = data.url;
        return;
      } else {
        say("Could not start checkout", true);
      }
    } catch {
      say("Cannot reach the server. Check your connection.", true);
    }
    button.disabled = false;
  }

  function productCard(title, description, forSale, body) {
    const card = el("div", "card");
    card.appendChild(el("h3", "", title));
    if (description) card.appendChild(el("p", "", description));
    const button = el("button", "button small", forSale ? "Buy" : "Not available yet");
    button.type = "button";
    button.disabled = !forSale;
    if (forSale) button.addEventListener("click", () => buy(body, button));
    card.appendChild(button);
    return card;
  }

  async function loadProducts() {
    const membership = $("membership");
    const adventures = $("adventures");
    const soon = $("soon");
    try {
      const res = await fetch("/api/store/products");
      if (!res.ok) throw new Error();
      const data = await res.json();

      membership.replaceChildren(
        productCard(data.membership.title, data.membership.description, data.membership.forSale, { kind: "membership" })
      );

      adventures.replaceChildren(
        ...data.adventures.map((a) =>
          productCard(a.title, a.subtitle, a.forSale, { kind: "adventure", adventureSlug: a.slug })
        )
      );
      if (data.adventures.length === 0) adventures.appendChild(el("p", "", "No adventures yet."));

      soon.replaceChildren(
        ...data.comingSoon.map((p) => {
          const card = el("div", "card soon");
          card.appendChild(el("h3", "", p.title));
          card.appendChild(el("p", "", p.description));
          card.appendChild(el("span", "tag", "Coming soon"));
          return card;
        })
      );
    } catch {
      membership.replaceChildren(el("p", "", "The storefront could not be loaded. Please try again later."));
    }
  }

  $("signin-form").addEventListener("submit", signIn);
  $("signout").addEventListener("click", signOut);
  showSignedIn();
  loadProducts();
})();
