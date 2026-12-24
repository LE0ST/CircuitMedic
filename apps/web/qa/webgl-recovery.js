// Browser regression probe. Run in DevTools on an idle visible 3D bench
// with effects disabled. Do not navigate or move the camera during the test.
(async () => {
  const canvas = document.querySelector('.wb3d-canvas-host canvas');
  const metrics = () => window.__CIRCUITMEDIC_3D_METRICS__;
  const before = metrics();
  const extension = canvas?.getContext('webgl2')?.getExtension('WEBGL_lose_context');
  if (!extension || !before || before.paused) throw Error('Requires a visible WebGL2 bench');
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let restored = false;
  const markRestored = () => { restored = true; };
  canvas.addEventListener('webglcontextrestored', markRestored);
  try {
    extension.loseContext();
    await wait(500);
    extension.restoreContext();
    const deadline = performance.now() + 12000;
    while (!restored || metrics().renderCount <= before.renderCount) {
      if (performance.now() > deadline) throw Error('Bench did not redraw automatically');
      await wait(100);
    }
    const after = metrics();
    if (canvas !== document.querySelector('.wb3d-canvas-host canvas') ||
        after.liveEngineCount !== 1 || after.maxConcurrentRaf > 1) {
      throw Error('Workbench lifecycle regression');
    }
    for (const key of ['engineInstanceId', 'rendererInitCount', 'cameraPos', 'cameraTarget',
                       'cameraZoom', 'probePos']) {
      if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
        throw Error('Changed during recovery: ' + key);
      }
    }
    return { restored, frames: after.renderCount - before.renderCount };
  } finally {
    canvas.removeEventListener('webglcontextrestored', markRestored);
  }
})();
