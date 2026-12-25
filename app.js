/* عربية على الترابيزة — AR.js (pattern tracking) + three.js
   Marker: assets/patt.hiro  |  Model: assets/car.glb (CC0)  */
(function () {
  'use strict';

  var cfg = window.AR_CONFIG || {};
  var IMAGE_MODE = cfg.sourceType === 'image';
  var MARKER_URL = 'assets/patt.hiro';
  var CAMERA_PARA = 'assets/camera_para.dat';
  var MODEL_URL = 'assets/car.glb';

  function $(id) { return document.getElementById(id); }

  var el = {
    landing: $('landing'),
    start: $('start'),
    hint: $('hint'),
    status: $('status'),
    error: $('error'),
    errorText: $('error-text'),
    retry: $('retry')
  };

  var state = { started: false, detected: false, lostAt: 0 };

  /* ------------------------------------------------------------------ scene */
  var scene = new THREE.Scene();
  var camera = new THREE.Camera();
  scene.add(camera);

  var renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = 'webgl';
  renderer.domElement.style.opacity = '0';
  document.body.appendChild(renderer.domElement);

  var markerRoot = new THREE.Group();
  markerRoot.visible = false;
  scene.add(markerRoot);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x93a4b8, 1.2));
  var keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
  keyLight.position.set(1.4, 3.0, 1.8);
  scene.add(keyLight);
  var fillLight = new THREE.DirectionalLight(0xcfe0ff, 0.55);
  fillLight.position.set(-2.0, 1.4, -1.6);
  scene.add(fillLight);

  /* a cheap procedural sky so the car's paint has something to reflect */
  (function buildEnvironment() {
    try {
      var c = document.createElement('canvas');
      c.width = 512; c.height = 256;
      var g = c.getContext('2d');
      var grad = g.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0.00, '#e9f1fa');
      grad.addColorStop(0.48, '#ffffff');
      grad.addColorStop(0.52, '#d8dee5');
      grad.addColorStop(1.00, '#3f464d');
      g.fillStyle = grad;
      g.fillRect(0, 0, 512, 256);
      var tex = new THREE.CanvasTexture(c);
      tex.mapping = THREE.EquirectangularReflectionMapping;
      var pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      scene.environment = pmrem.fromEquirectangular(tex).texture;
      tex.dispose();
      pmrem.dispose();
    } catch (e) { /* reflections are a bonus, never fatal */ }
  })();

  /* soft contact shadow so the car does not look like it is floating */
  (function buildShadow() {
    var s = 256;
    var c = document.createElement('canvas');
    c.width = s; c.height = s;
    var g = c.getContext('2d');
    var rg = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    rg.addColorStop(0.00, 'rgba(0,0,0,0.45)');
    rg.addColorStop(0.45, 'rgba(0,0,0,0.20)');
    rg.addColorStop(1.00, 'rgba(0,0,0,0.00)');
    g.fillStyle = rg;
    g.fillRect(0, 0, s, s);
    var tex = new THREE.CanvasTexture(c);
    var mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
    var mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.9), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.001;
    markerRoot.add(mesh);
  })();

  /* ------------------------------------------------------------------- car */
  var carPromise = new Promise(function (resolve, reject) {
    var loader = new THREE.GLTFLoader();
    loader.load(MODEL_URL, function (gltf) {
      var car = gltf.scene;

      /* the sample asset ships the cloth the toy was photographed on;
         in AR the counter is the surface, so drop it */
      var backdrop = /fabric|cloth|backdrop|ground|floor/i;
      var drop = [];

      car.traverse(function (o) {
        if (o.name && backdrop.test(o.name)) { drop.push(o); return; }
        if (!o.isMesh || !o.material) return;
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        for (var i = 0; i < mats.length; i++) {
          var m = mats[i];
          if (m.transmission && m.transmission > 0) {
            /* transmission needs an extra render pass and goes black on some
               phones; a plain translucent material looks the same in AR */
            m.transmission = 0;
            m.transparent = true;
            m.opacity = 0.30;
            m.roughness = Math.min(m.roughness === undefined ? 0.1 : m.roughness, 0.15);
            m.depthWrite = false;
          }
          m.envMapIntensity = 1.0;
          m.needsUpdate = true;
        }
        o.frustumCulled = false;
      });

      drop.forEach(function (o) { if (o.parent) o.parent.remove(o); });

      /* fit the car to the marker: longest side ~0.95 of a marker edge,
         centred, sitting on the marker plane */
      var box = new THREE.Box3().setFromObject(car);
      var size = new THREE.Vector3();
      box.getSize(size);
      var longest = Math.max(size.x, size.z) || 1;
      car.scale.multiplyScalar(0.95 / longest);

      box.setFromObject(car);
      var center = new THREE.Vector3();
      box.getCenter(center);
      car.position.x -= center.x;
      car.position.z -= center.z;
      car.position.y -= box.min.y;
      car.position.y += 0.002;

      markerRoot.add(car);
      resolve(car);
    }, function (xhr) {
      if (xhr && xhr.total) {
        var pct = Math.round((xhr.loaded / xhr.total) * 100);
        if (el.status && state.started && !state.detected) {
          el.status.textContent = 'بنحمّل العربية… ' + pct + '٪';
        }
      }
    }, reject);
  });

  /* --------------------------------------------------------------------- AR */
  var source = null, context = null;

  function styleVideo() {
    var v = source && source.domElement;
    if (!v) return;
    v.style.position = 'fixed';
    v.style.top = '0';
    v.style.left = '0';
    v.style.zIndex = '1';
    v.style.backgroundColor = '#000';
    if (v.tagName === 'VIDEO') {
      v.setAttribute('playsinline', '');
      v.setAttribute('muted', '');
      v.muted = true;
    }
  }

  function initAR() {
    source = new THREEx.ArToolkitSource({
      sourceType: IMAGE_MODE ? 'image' : 'webcam',
      sourceUrl: cfg.sourceUrl || '',
      sourceWidth: 640,
      sourceHeight: 480,
      displayWidth: window.innerWidth,
      displayHeight: window.innerHeight
    });

    source.init(function onReady() {
      styleVideo();
      onResize();
      setStatus(IMAGE_MODE ? 'بندوّر على العلامة…' : 'وجّه الكاميرا على العلامة');
    }, function onError(err) {
      showError(err);
    });

    context = new THREEx.ArToolkitContext({
      cameraParametersUrl: CAMERA_PARA,
      detectionMode: 'mono',
      maxDetectionRate: 30,
      canvasWidth: 640,
      canvasHeight: 480
    });

    context.init(function onCompleted() {
      camera.projectionMatrix.copy(context.getProjectionMatrix());
    });

    new THREEx.ArMarkerControls(context, markerRoot, {
      type: 'pattern',
      patternUrl: MARKER_URL,
      changeMatrixMode: 'modelViewMatrix'
    });

    styleVideo();
    renderer.domElement.style.opacity = '1';
  }

  function onResize() {
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (source && source.ready === true && source.domElement) {
      source.onResizeElement();
      source.copyElementSizeTo(renderer.domElement);
      if (context && context.arController) {
        source.copyElementSizeTo(context.arController.canvas);
      }
      if (context) camera.projectionMatrix.copy(context.getProjectionMatrix());
    }
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', function () { setTimeout(onResize, 300); });

  /* ----------------------------------------------------------------- render */
  function frameIsReady() {
    var d = source && source.domElement;
    if (!d) return false;
    if (IMAGE_MODE) return !!(d.complete && d.naturalWidth > 0);
    return d.readyState >= 2 && d.videoWidth > 0;
  }

  function render() {
    requestAnimationFrame(render);
    if (!source || !context || source.ready !== true || !frameIsReady()) return;

    context.update(source.domElement);
    renderer.render(scene, camera);

    if (markerRoot.visible) {
      state.lostAt = 0;
      if (!state.detected) {
        state.detected = true;
        if (el.hint) el.hint.classList.add('gone');
        if (el.status) el.status.textContent = '';
      }
    } else if (state.detected) {
      if (!state.lostAt) state.lostAt = Date.now();
      if (Date.now() - state.lostAt > 1200 && el.hint) {
        el.hint.classList.remove('gone');
        el.hint.textContent = 'العلامة خرجت من الصورة — رجّعها في الكادر';
      }
    }
  }
  render();

  /* --------------------------------------------------------------------- UI */
  function setStatus(text) {
    if (el.status) el.status.textContent = text || '';
  }

  function showError(err) {
    var name = (err && err.name) || '';
    var msg;
    if (name === 'NotAllowedError' || name === 'SecurityError') {
      msg = 'المتصفح مش مسموح له بالكاميرا. من سفاري: زر «aA» جنب العنوان ← إعدادات الموقع ← الكاميرا ← السماح، وبعدين جرّب تاني.';
    } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
      msg = 'مفيش كاميرا متاحة للمتصفح ده.';
    } else if (!window.isSecureContext) {
      msg = 'الصفحة لازم تتفتح على https عشان الكاميرا تشتغل.';
    } else if (err && err.message) {
      msg = 'المتصفح رجّع خطأ: ' + err.message;
    } else {
      msg = 'مش قادر أفتح الكاميرا. لو اللينك مفتوح جوه متصفح تطبيق (فيسبوك أو انستجرام)، افتحه في سفاري.';
    }
    if (el.errorText) el.errorText.textContent = msg;
    if (el.error) el.error.classList.remove('hidden');
    if (el.landing) el.landing.classList.add('hidden');
    if (el.hint) el.hint.classList.add('gone');
    setStatus('');
  }

  function start() {
    if (state.started) return;
    state.started = true;
    if (el.landing) el.landing.classList.add('hidden');
    if (el.hint) el.hint.classList.remove('gone');
    setStatus('بنشغّل الكاميرا…');
    carPromise.catch(function () {
      setStatus('الموديل مش راضي يحمل — افتح الصفحة تاني');
    });
    initAR();
  }

  if (el.start) el.start.addEventListener('click', start);
  if (el.retry) el.retry.addEventListener('click', function () { location.reload(); });

  if (IMAGE_MODE) {
    start();
  } else if (!window.isSecureContext) {
    showError({ name: 'InsecureContext' });
  }
})();
