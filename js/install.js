//copy buttons on the install commands
(function () {
  "use strict";

  //clipboard api needs https, this way works without it
  function copy(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (ok, fail) {
      var pad = document.createElement("textarea");
      pad.value = text;
      pad.setAttribute("readonly", "");
      //has to be off screen, can't select something hidden
      pad.style.cssText = "position:fixed;top:-100px;opacity:0";
      document.body.appendChild(pad);
      pad.select();
      var done = false;
      try { done = document.execCommand("copy"); } catch (err) { done = false; }
      document.body.removeChild(pad);
      done ? ok() : fail(new Error("copy refused"));
    });
  }

  //last button clicked gets the status line
  var speaker = null;

  document.querySelectorAll(".cmd__copy").forEach(function (btn) {
    var text = document.getElementById(btn.dataset.copy);
    var label = btn.querySelector(".cmd__copy-label");
    var note = document.getElementById(btn.dataset.note);
    var timer = 0;

    btn.addEventListener("click", function () {
      copy(text.textContent.trim()).then(function () {
        say("Copied", "Command copied to the clipboard");
      }, function () {
        say("Select it", "Copy failed. Select the command and copy it.");
      });
    });

    //status line is for screen readers
    function say(short, full) {
      label.textContent = short;
      btn.classList.add("is-said");
      if (note) {
        note.textContent = full;
        speaker = btn;
      }
      clearTimeout(timer);
      timer = setTimeout(function () {
        label.textContent = "Copy";
        btn.classList.remove("is-said");
        if (note && speaker === btn) {
          note.textContent = "";
          speaker = null;
        }
      }, 2000);
    }
  });
})();
