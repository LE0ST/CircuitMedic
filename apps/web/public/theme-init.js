(function () {
  try {
    var rawPrefs = localStorage.getItem('circuitmedic.preferences.v1');
    var parsed = null;
    if (rawPrefs) {
      try {
        parsed = JSON.parse(rawPrefs);
      } catch (err) {
        parsed = null;
      }
    }
    var savedTheme =
      parsed &&
      (parsed.themePref === 'light' ||
        parsed.themePref === 'dark' ||
        parsed.themePref === 'system')
        ? parsed.themePref
        : localStorage.getItem('circuitmedic.theme');
    var pref =
      savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system'
        ? savedTheme
        : 'system';
    var resolved =
      pref === 'system'
        ? window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : pref;
    var reduceMotion =
      parsed && typeof parsed.reduceMotion === 'boolean'
        ? parsed.reduceMotion
        : Boolean(
            window.matchMedia &&
              window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          );
    var effectsOff = Boolean(parsed && parsed.disableVisualEffects === true);
    var root = document.documentElement;
    root.dataset.theme = resolved;
    root.dataset.themePref = pref;
    root.dataset.reduceMotion = reduceMotion ? 'true' : 'false';
    root.dataset.visualEffects = effectsOff ? 'off' : 'on';
  } catch (e) {}
})();
