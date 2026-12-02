(() => {
  "use strict";
  const form = document.getElementById("registration-form");
  const program = document.getElementById("program-select");
  const outdoorOption = document.getElementById("outdoor-option");
  const request = form.elements["Sibling discount requested"];
  const consent = document.getElementById("track-roster-consent");
  const status = document.getElementById("sibling-status");
  const submit = document.getElementById("submit-registration");
  const next = form.elements["_next"];
  const standardNext = next.value;
  const endpoint = "https://rxhkfyfjdzmurqgzbxad.supabase.co/functions/v1/fs-register";
  let lastRequest = "";
  let submissionKey = "";
  let busy = false;

  function isOutdoor() {
    return program.value === outdoorOption.value;
  }

  function updateVisibility() {
    const outdoor = isOutdoor();
    document.getElementById("sibling-request-field").hidden = !outdoor;
    document.getElementById("sibling-note").hidden = !outdoor;
    request.disabled = !outdoor;
    document.getElementById("track-roster-consent-field").hidden = !outdoor;
    document.getElementById("outdoor-rate").hidden = !outdoor;
    consent.disabled = !outdoor;
    submit.textContent = outdoor && consent.checked && !request.checked
      ? "SUBMIT & CONTINUE TO PAYMENT"
      : "SUBMIT REGISTRATION REQUEST";
    consent.required = outdoor && request.checked;
    if (!busy) status.textContent = "";
  }

  function setReference(reference) {
    let field = form.querySelector('input[name="Registration ID"]');
    if (!field) {
      field = document.createElement("input");
      field.type = "hidden";
      field.name = "Registration ID";
      form.append(field);
    }
    field.value = reference;
  }

  program.addEventListener("change", updateVisibility);
  request.addEventListener("change", updateVisibility);
  consent.addEventListener("change", updateVisibility);
  updateVisibility();

  form.addEventListener("submit", async event => {
    if (busy) {
      event.preventDefault();
      return;
    }
    if (!isOutdoor() || !consent.checked) return;
    event.preventDefault();
    next.value = standardNext;
    form.querySelector('input[name="Registration ID"]')?.remove();

    const fields = Object.fromEntries(new FormData(form));
    const payload = {
      program: outdoorOption.value,
      first_name: fields["Athlete first name"],
      last_name: fields["Athlete last name"],
      guardian_name: fields["Parent/Guardian"],
      email: fields.email,
      phone: fields.Phone,
      consent: consent.checked,
      sibling_discount_requested: request.checked
    };
    const fingerprint = JSON.stringify(payload);
    const controls = [program, request, consent, submit];

    busy = true;
    for (const field of controls) field.disabled = true;
    status.textContent = "Saving your private registration reference…";
    try {
      if (fingerprint !== lastRequest) {
        submissionKey = crypto.randomUUID();
        lastRequest = fingerprint;
      }
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        credentials: "omit",
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({...payload, submission_key: submissionKey})
      });
      if (!response.ok) throw new Error("Roster request failed");
      const {registration_id: reference} = await response.json();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reference)) {
        throw new Error("Invalid registration reference");
      }

      setReference(reference);
      if (!payload.sibling_discount_requested) {
        const destination = new URL("/registration.html#track-payments", window.location.origin);
        destination.search = new URLSearchParams({registration_id: reference, fee: "full"});
        next.value = destination.href;
      }
      status.textContent = "Request saved. Continuing to the form confirmation…";
    } catch {
      // Keep the existing email intake available when the private roster is unreachable.
      status.textContent = "Continuing to the registration confirmation. Staff will review your request by email.";
    }
    for (const field of controls.slice(0, -1)) field.disabled = false;
    try {
      HTMLFormElement.prototype.submit.call(form);
    } catch {
      busy = false;
      submit.disabled = false;
      status.textContent = "The form could not be sent. Try again or email floridaspeedacademy@gmail.com.";
    }
  });

  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    busy = false;
    submit.disabled = false;
    next.value = standardNext;
    form.querySelector('input[name="Registration ID"]')?.remove();
    updateVisibility();
  });
})();
