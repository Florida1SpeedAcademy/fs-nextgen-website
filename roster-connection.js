(() => {
  "use strict";

  const params = new URLSearchParams(window.location.search);
  const reference = params.get("registration_id") || "";
  const validReference = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!validReference.test(reference)) return;

  const section = document.getElementById("track-payments");
  document.getElementById("checkout-reference").textContent = `Registration reference: ${reference}`;

  if (params.get("fee") === "full") {
    const checkout = new URL("https://buy.stripe.com/6oUdRb8cmdOJbM3gafcAo0c");
    checkout.searchParams.set("client_reference_id", reference);
    document.getElementById("outdoor-stripe-link").href = checkout.href;
    document.getElementById("outdoor-payment").hidden = false;
  } else {
    const guidance = document.getElementById("checkout-guidance");
    guidance.prepend("Contact us with your registration reference to confirm any remaining balance. ");
  }

  document.getElementById("signup").hidden = true;
  section.hidden = false;
})();
