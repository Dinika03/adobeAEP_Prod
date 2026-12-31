window.EDDLdataLayer = window.EDDLdataLayer || [];

// Google Apps Script web app backing login-page.html (apps-script/login-signup.gs).
const LOGIN_ENDPOINT = "https://script.google.com/macros/s/AKfycbzVg-mrYneCe4pjXKD44hAccLozUhVEfhog3evKJo-5Pyo8ewxrfXw_LyICiB7K67sC/exec";

const REMARKET_PROFILE_KEY = "remarketProfile";
const REMARKET_EMAIL_KEY = "remarketEmail"; // read by the Launch "Email" data element
const REMARKET_GUID_KEY = "remarketGuid";   // read by the Launch "GUID" data element
const REMARKET_GUID_COOKIE = "remarketGuid";

function setGuidCookie(guid, days) {
  if (!guid) return;
  const maxAge = (days || 365) * 24 * 60 * 60;
  document.cookie =
    REMARKET_GUID_COOKIE + "=" + encodeURIComponent(guid) +
    "; path=/; max-age=" + maxAge + "; SameSite=Lax";
}

function getGuidCookie() {
  const match = document.cookie.match(
    new RegExp("(?:^|; )" + REMARKET_GUID_COOKIE + "=([^;]*)")
  );
  return match ? decodeURIComponent(match[1]) : "";
}

document.addEventListener("DOMContentLoaded", function () {
  const profile = getRemarketProfile();
  const isAuthenticated = Boolean(profile && profile.email);
  const guid =
    (profile && profile.guid) ||
    sessionStorage.getItem(REMARKET_GUID_KEY) ||
    getGuidCookie() ||
    "";

  const userPayload = {
    authState: isAuthenticated ? "authenticated" : "anonymous"
  };

  if (guid) {
    userPayload.guid = guid;
  }

  window.EDDLdataLayer.push({
    event: "pageview",
    page: {
      pageName: document.title,
      url: window.location.href
    },
    user: userPayload
  });

  renderAuthNav();
  prefillQuoteEmail();
  switchPricingTab("monthly");
  initLoginPage();
});

function updatebuttonclick(id){
  updateElementClick(document.getElementById(id));
}

function updateElementClick(el){
    if (!el) {
      return;
    }

     let type = el.tagName.toLowerCase();

        // Conditional: change "a" to "link"
        if (type === "a") {
          type = "link";
        }
         else{
           type ="button"
         }

    const text = (el.textContent || el.innerText || "").trim();

    // Pricing cards carry the plan tier and billing cycle, so their eventName reads
    // e.g. "button click - subscribe now - business - yearly".
    let eventName = type + " click - " + text.toLowerCase();
    if (el.dataset.plan) {
      eventName += " - " + el.dataset.plan;
    }
    if (el.dataset.billing) {
      eventName += " - " + el.dataset.billing;
    }

    window.EDDLdataLayer.push({
      event: "cta",
      eventInfo: {
        eventName: eventName,
        eventAction: type,
        eventType: "click",
        eventText: text
      }
    });
}
//updated on 31dec
function generateGuid() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = Math.random() * 16 | 0;
    return (c === "x" ? r : (r & 0x3 | 0x8)).toString(16);
  });
}

function updateFormSubmissionEvent(id, guid, hashedEmail) {
  const userIdentity = {
    guid: guid || sessionStorage.getItem(REMARKET_GUID_KEY) || "",
    hashedEmail: hashedEmail || sessionStorage.getItem(REMARKET_EMAIL_KEY) || "",
    authState: getRemarketProfile() ? "authenticated" : "ambiguous"
  };

  window.EDDLdataLayer.push({
    event: "email_submit",
    user: userIdentity,
    eventInfo: {
      eventName: "email submit - get your quote",
      eventAction: "email submitted",
      eventType: "email",
      formId: id || ""
    }
  });

  window.EDDLdataLayer.push({
    event: "form_complete",
    user: userIdentity,
    eventInfo: {
      eventName: "form completed - get your quote",
      eventAction: "form completed",
      eventType: "form",
      formId: id || ""
    }
  });
}

function updateLoginSubmissionEvent(guid, hashedEmail) {
  const userIdentity = {
    guid: guid || sessionStorage.getItem(REMARKET_GUID_KEY) || "",
    hashedEmail: hashedEmail || sessionStorage.getItem(REMARKET_EMAIL_KEY) || "",
    authState: "authenticated"
  };

  window.EDDLdataLayer.push({
    event: "email_submit",
    user: userIdentity,
    eventInfo: {
      eventName: "email submit - login",
      eventAction: "email submitted",
      eventType: "email"
    }
  });

  window.EDDLdataLayer.push({
    event: "form_complete",
    user: userIdentity,
    eventInfo: {
      eventName: "form completed - login",
      eventAction: "form completed",
      eventType: "form"
    }
  });
}

/*function updateFormSubmissionEvent(id){

     window.EDDLdataLayer.push({
          event: "email_submit",
          eventInfo: {
            eventName: "email submit - get your quote",
            eventAction: "email submitted",
            eventType: "email"
          }

    });
    window.EDDLdataLayer.push({
          event: "form_complete",
          eventInfo: {
            eventName: "form completed - get your quote",
            eventAction: "form completed",
            eventType: "form"
          }
        });
}

function updateLoginSubmissionEvent(){

     window.EDDLdataLayer.push({
          event: "email_submit",
          eventInfo: {
            eventName: "email submit - login",
            eventAction: "email submitted",
            eventType: "email"
          }
    });
    window.EDDLdataLayer.push({
          event: "form_complete",
          eventInfo: {
            eventName: "form completed - login",
            eventAction: "form completed",
            eventType: "form"
          }
        });
}*/ 


/* ------------------------------------------------------------------
   Login session
   ------------------------------------------------------------------ */

// Same normalisation as the Launch "click - submit button" rule and as
// sha256HexEmail() in the Apps Script: trim, lowercase, SHA-256, hex.
async function hashEmailSHA256(email){
  const normalized = (email || "").trim().toLowerCase();
  const bytes = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map(function(b){ return b.toString(16).padStart(2, "0"); })
    .join("");
}

function getRemarketProfile(){
  try {
    return JSON.parse(sessionStorage.getItem(REMARKET_PROFILE_KEY));
  } catch (err) {
    return null;
  }
}

function setRemarketProfile(profile){
  try {
    sessionStorage.setItem(REMARKET_PROFILE_KEY, JSON.stringify(profile));
  } catch (err) {
    console.warn("Could not store the login session:", err);
  }
}

function clearRemarketSession(){
  try {
    sessionStorage.removeItem(REMARKET_PROFILE_KEY);
    // Also drop the hash, so Alloy stops sending an authenticated identity.
    sessionStorage.removeItem(REMARKET_EMAIL_KEY);
    sessionStorage.removeItem(REMARKET_GUID_KEY); //updated on 31 dec
  } catch (err) {
    console.warn("Could not clear the login session:", err);
  }
}

// Fills every [data-auth-nav] placeholder with a Login link or a greeting + Logout.
function renderAuthNav(){
  const hosts = document.querySelectorAll("[data-auth-nav]");
  if (!hosts.length) {
    return;
  }

  const profile = getRemarketProfile();

  hosts.forEach(function(host){
    // Each page passes its own teleportHQ sizing class for the nav buttons.
    const buttonClass = (host.getAttribute("data-button-class") || "") + " button";
    host.textContent = "";

    if (profile && profile.firstName) {
      const greeting = document.createElement("span");
      greeting.className = buttonClass;
      greeting.textContent = "Hi, " + profile.firstName;
      host.appendChild(greeting);

      const logout = document.createElement("button");
      logout.className = buttonClass;
      logout.id = "cta_logout";
      logout.textContent = "Logout";
      logout.addEventListener("click", function(){
        updateElementClick(logout);
        logoutRemarket(profile);
      });
      host.appendChild(logout);
    } else {
      const login = document.createElement("button");
      login.className = buttonClass;
      login.id = "cta_login_nav";
      login.addEventListener("click", function(){ updateElementClick(login); });

      const link = document.createElement("a");
      link.href = "login-page.html";
      link.textContent = "Login";
      login.appendChild(link);

      host.appendChild(login);
    }
  });
}

function logoutRemarket(profile){
  clearRemarketSession();

  // Drop the autofilled address too, but leave anything the visitor typed themselves.
  const quoteEmail = document.querySelector("#getQuoteForm #contact-form-3-email");
  if (quoteEmail && profile && quoteEmail.value === profile.email) {
    quoteEmail.value = "";
  }

  renderAuthNav();
}

// Get-a-Quote only pre-populates for a logged-in visitor.
function prefillQuoteEmail(){
  const field = document.querySelector("#getQuoteForm #contact-form-3-email");
  if (!field || field.value) {
    return;
  }

  const profile = getRemarketProfile();
  if (profile && profile.email) {
    field.value = profile.email;
  }
}


/* ------------------------------------------------------------------
   Offers page - pricing plan tabs
   ------------------------------------------------------------------ */

// Shows one billing cycle's cards and marks the matching tab active.
// Pass the tab's id to also emit the cta event; omit it for the initial render.
// The whole pricing section sits inside an <a> to the quote page, so the click
// has to be cancelled or the tabs navigate away instead of filtering.
function switchPricingTab(billing, id, clickEvent){
  if (clickEvent) {
    clickEvent.preventDefault();
  }

  if (id) {
    updatebuttonclick(id);
  }

  const monthlyTab = document.getElementById("cta_9");
  const yearlyTab = document.getElementById("cta_12");
  const monthlyCards = document.querySelector(".pricing14-container1");
  const yearlyCards = document.querySelector(".pricing14-container2");
  if (!monthlyTab || !yearlyTab || !monthlyCards || !yearlyCards) {
    return;
  }

  const showMonthly = billing !== "yearly";
  monthlyCards.style.display = showMonthly ? "" : "none";
  yearlyCards.style.display = showMonthly ? "none" : "";
  setPricingTabActive(monthlyTab, showMonthly);
  setPricingTabActive(yearlyTab, !showMonthly);
}

function setPricingTabActive(tab, active){
  tab.classList.toggle("thq-button-filled", active);
  tab.classList.toggle("thq-button-outline", !active);
  tab.setAttribute("aria-pressed", active ? "true" : "false");
}


/* ------------------------------------------------------------------
   Login page
   ------------------------------------------------------------------ */
function initLoginPage(){
  const form = document.getElementById("loginForm");
  if (!form) {
    return;
  }

  const emailField = document.getElementById("contact-form-3-email");
  const firstNameField = document.getElementById("login-first-name");
  const lastNameField = document.getElementById("login-last-name");
  const actionField = document.getElementById("login-action");
  const details = document.getElementById("login-details");
  const welcome = document.getElementById("login-welcome");
  const submitLabel = document.getElementById("login-submit-label");
  const loadingMessage = document.getElementById("loadingMessage");
  const iframe = document.querySelector('iframe[name="hidden_iframe"]');

  form.action = LOGIN_ENDPOINT;

  // Hidden guid field so Apps Script saves the same UUID on new signups
  let guidField = form.querySelector('input[name="guid"]');
  if (!guidField) {
    guidField = document.createElement("input");
    guidField.type = "hidden";
    guidField.name = "guid";
    form.appendChild(guidField);
  }

  let submitted = false;
  let latestLookup = 0;
  let autofilledFirstName = "";
  let currentGuid = "";
  let currentHashedEmail = "";

  function showSignupState(){
    if (welcome) {
      welcome.textContent = "";
      welcome.style.display = "none";
    }
    details.style.display = "";
    firstNameField.required = true;
    lastNameField.required = true;
    if (autofilledFirstName && firstNameField.value === autofilledFirstName) {
      firstNameField.value = "";
    }
    autofilledFirstName = "";
    currentGuid = "";
    guidField.value = "";
    actionField.value = "signup";
    submitLabel.textContent = "Sign up";
  }

  function showReturningState(firstName, guid){
    if (welcome) {
      welcome.textContent = "Welcome back, " + firstName + ".";
      welcome.style.display = "";
    }
    details.style.display = "none";
    firstNameField.required = false;
    lastNameField.required = false;
    firstNameField.value = firstName;
    autofilledFirstName = firstName;
    currentGuid = guid || "";
    guidField.value = currentGuid;
    actionField.value = "login";
    submitLabel.textContent = "Log in";
  }

  emailField.addEventListener("blur", function(){
    const value = emailField.value.trim();
    if (!value || value.indexOf("@") === -1) {
      showSignupState();
      return;
    }

    const token = ++latestLookup;
    hashEmailSHA256(value).then(function(hash){
      currentHashedEmail = hash;
      lookupKnownUser(hash, function(result){
        if (token !== latestLookup) {
          return;
        }
        if (result && result.found && result.firstName) {
          showReturningState(result.firstName, result.guid);
        } else {
          showSignupState();
        }
      });
    }).catch(function(err){
      console.warn("Email lookup skipped:", err);
      showSignupState();
    });
  });

  form.addEventListener("submit", function(){
    submitted = true;
    if (loadingMessage) {
      loadingMessage.style.display = "block";
    }

    if (!currentGuid) {
      currentGuid = generateGuid();
    }
    guidField.value = currentGuid;

    const email = emailField.value.trim();
    setRemarketProfile({
      guid: currentGuid,
      firstName: (firstNameField.value || "").trim(),
      email: email
    });
    sessionStorage.setItem(REMARKET_GUID_KEY, currentGuid);
    setGuidCookie(currentGuid, 365);

    hashEmailSHA256(email).then(function(hash){
      currentHashedEmail = hash;
      sessionStorage.setItem(REMARKET_EMAIL_KEY, hash);
    }).catch(function(err){
      console.warn("Could not hash the email for the AEP identity:", err);
    });
  });

  iframe.addEventListener("load", function(){
    if (!submitted) {
      return; // ignore initial about:blank load
    }
    submitted = false;

    const guid = currentGuid || sessionStorage.getItem(REMARKET_GUID_KEY) || "";
    const hashedEmail = currentHashedEmail || sessionStorage.getItem(REMARKET_EMAIL_KEY) || "";

    updateLoginSubmissionEvent(guid, hashedEmail);
    renderAuthNav();
    setTimeout(function(){
      window.location.href = "index.html";
    }, 1500);
  });

  showSignupState();
}

/*function initLoginPage(){
  const form = document.getElementById("loginForm");
  if (!form) {
    return;
  }

  const emailField = document.getElementById("contact-form-3-email");
  const firstNameField = document.getElementById("login-first-name");
  const lastNameField = document.getElementById("login-last-name");
  const actionField = document.getElementById("login-action");
  const details = document.getElementById("login-details");
  const welcome = document.getElementById("login-welcome");
  const submitLabel = document.getElementById("login-submit-label");
  const loadingMessage = document.getElementById("loadingMessage");
  const iframe = document.querySelector('iframe[name="hidden_iframe"]');

  form.action = LOGIN_ENDPOINT;

  let submitted = false;
  let latestLookup = 0;
  let autofilledFirstName = "";

  function showSignupState(){
    if (welcome) {
      welcome.textContent = "";
      welcome.style.display = "none";
    }
    details.style.display = "";
    // Hidden required fields block submission, so toggle them with visibility.
    firstNameField.required = true;
    lastNameField.required = true;
    // Don't carry a recognised visitor's name over to a different address.
    if (autofilledFirstName && firstNameField.value === autofilledFirstName) {
      firstNameField.value = "";
    }
    autofilledFirstName = "";
    actionField.value = "signup";
    submitLabel.textContent = "Sign up";
  }

  function showReturningState(firstName){
    if (welcome) {
      welcome.textContent = "Welcome back, " + firstName + ".";
      welcome.style.display = "";
    }
    details.style.display = "none";
    firstNameField.required = false;
    lastNameField.required = false;
    firstNameField.value = firstName;
    autofilledFirstName = firstName;
    actionField.value = "login";
    submitLabel.textContent = "Log in";
  }

  // Look the visitor up by hash only - the plain address never goes in a URL.
  emailField.addEventListener("blur", function(){
    const value = emailField.value.trim();
    if (!value || value.indexOf("@") === -1) {
      showSignupState();
      return;
    }

    const token = ++latestLookup;
    hashEmailSHA256(value).then(function(hash){
      lookupKnownUser(hash, function(result){
        if (token !== latestLookup) {
          return; // superseded by a newer lookup
        }
        if (result && result.found && result.firstName) {
          showReturningState(result.firstName);
        } else {
          showSignupState();
        }
      });
    }).catch(function(err){
      // Never block the visitor on a lookup problem - fall back to signing up.
      console.warn("Email lookup skipped:", err);
      showSignupState();
    });
  });

  form.addEventListener("submit", function(){
    submitted = true;
    if (loadingMessage) {
      loadingMessage.style.display = "block";
    }

    const email = emailField.value.trim();
    setRemarketProfile({
      firstName: (firstNameField.value || "").trim(),
      email: email
    });

    // Belt and braces alongside the Launch rule, which computes the same value.
    hashEmailSHA256(email).then(function(hash){
      sessionStorage.setItem(REMARKET_EMAIL_KEY, hash);
    }).catch(function(err){
      console.warn("Could not hash the email for the AEP identity:", err);
    });
  });

  iframe.addEventListener("load", function(){
    if (!submitted) {
      return; // the iframe's own about:blank load
    }
    updateLoginSubmissionEvent();
    renderAuthNav();
    setTimeout(function(){
      window.location.href = "index.html";
    }, 1500);
  });

  showSignupState();
}*/

// JSONP: Apps Script /exec redirects to script.googleusercontent.com, which makes
// a cross-origin fetch unreliable, so the response is loaded as a script instead.
function lookupKnownUser(hashedEmail, callback){
  const name = "remarketLookup_" + Date.now() + "_" + Math.floor(Math.random() * 1e6);
  const script = document.createElement("script");
  let done = false;

  function finish(result){
    if (done) {
      return;
    }
    done = true;
    clearTimeout(timer);
    delete window[name];
    if (script.parentNode) {
      script.parentNode.removeChild(script);
    }
    callback(result);
  }

  const timer = setTimeout(function(){ finish(null); }, 8000);

  window[name] = finish;
  script.src = LOGIN_ENDPOINT +
    "?hashedEmail=" + encodeURIComponent(hashedEmail) +
    "&callback=" + name;
  script.onerror = function(){ finish(null); };
  document.head.appendChild(script);
}
