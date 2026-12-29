/*!
 * bug-report.js — a standalone, zero-dependency in-app bug reporter.
 *
 * Drop this single file into any web project and include it with:
 *
 *   <script defer src="/assets/bug-report.js"
 *           data-endpoint="/api/bug-report"
 *           data-repo="owner/repo"
 *           data-env="dev"
 *           data-version="1.0.0"></script>
 *
 * It reads configuration from the script's data-* attributes, from
 * <meta name="bv-env"> / <meta name="bv-repo"> / <meta name="bv-version">, or
 * from window.BugReportConfig = { endpoint, repo, env, version }.
 *
 * The widget injects its own scoped CSS, respects host CSS custom properties
 * (with clean fallbacks), and is safe on Chromium 109 / Firefox ESR 115.
 * It captures screenshots and short WebM recordings entirely client-side;
 * recordings are never uploaded by the default endpoint.
 *
 * In `prod` builds only, uncaught errors and unhandled rejections are
 * deduplicated, rate-limited (3/session), sanitized, and auto-reported.
 */
(function () {
    'use strict';

    if (typeof window === 'undefined' || typeof document === 'undefined') {
        return;
    }
    if (window.__bvBugReportLoaded) {
        return;
    }
    window.__bvBugReportLoaded = true;

    // ------------------------------------------------------------------
    // Configuration
    // ------------------------------------------------------------------

    function findScript() {
        if (document.currentScript && document.currentScript.src) {
            return document.currentScript;
        }
        var scripts = document.getElementsByTagName('script');
        for (var i = scripts.length - 1; i >= 0; i--) {
            var src = scripts[i].src || '';
            if (src.indexOf('bug-report.js') !== -1) {
                return scripts[i];
            }
        }
        return null;
    }

    function metaContent(name) {
        var node = document.querySelector('meta[name="' + name + '"]');
        return node ? node.getAttribute('content') : null;
    }

    var scriptEl = findScript();
    var external = window.BugReportConfig || {};

    function pick(attr, externalKey, metaName, fallback) {
        var fromScript = scriptEl ? scriptEl.getAttribute(attr) : null;
        if (fromScript) {
            return fromScript;
        }
        if (external[externalKey]) {
            return external[externalKey];
        }
        var fromMeta = metaName ? metaContent(metaName) : null;
        if (fromMeta) {
            return fromMeta;
        }
        return fallback;
    }

    var config = {
        endpoint: pick('data-endpoint', 'endpoint', null, '/api/bug-report'),
        repo: pick('data-repo', 'repo', 'bv-repo', ''),
        env: pick('data-env', 'env', 'bv-env', 'dev'),
        version: pick('data-version', 'version', 'bv-version', '0.0.0')
    };

    // ------------------------------------------------------------------
    // Sanitizer
    // ------------------------------------------------------------------

    function sanitizeText(input) {
        if (input === null || input === undefined) {
            return '';
        }
        var text = String(input);
        text = text.replace(/Bearer\s+[A-Za-z0-9._~+\/=-]+/gi, 'Bearer [REDACTED]');
        text = text.replace(/\bsk-[A-Za-z0-9_-]{6,}/g, '[REDACTED_KEY]');
        text = text.replace(/\bghp_[A-Za-z0-9]{6,}/g, '[REDACTED_KEY]');
        text = text.replace(/\bgithub_pat_[A-Za-z0-9_]{6,}/g, '[REDACTED_KEY]');
        text = text.replace(/\bAIza[A-Za-z0-9_-]{8,}/g, '[REDACTED_KEY]');
        text = text.replace(/\bxox[baprs]-[A-Za-z0-9-]{6,}/g, '[REDACTED_KEY]');
        text = text.replace(/(api[_-]?key\s*[=:]\s*)["']?[A-Za-z0-9._-]+/gi, '$1[REDACTED]');
        text = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]');
        text = text.replace(/(\/home\/)[^\/\s]+(\/)/g, '$1[user]$2');
        text = text.replace(/([A-Za-z]:\\Users\\)[^\\\s]+(\\|$)/gi, '$1[user]$2');
        return text;
    }

    // ------------------------------------------------------------------
    // Error ring buffer + production auto-reporting
    // ------------------------------------------------------------------

    var MAX_ERRORS = 20;
    var MAX_AUTO_REPORTS = 3;
    var errorBuffer = [];
    var autoReportCount = 0;
    var seenHashes = {};

    function hashString(value) {
        var hash = 5381;
        for (var i = 0; i < value.length; i++) {
            hash = ((hash << 5) + hash) + value.charCodeAt(i);
            hash = hash | 0;
        }
        return 'h' + hash;
    }

    function safeString(value) {
        if (value === null || value === undefined) {
            return '';
        }
        if (value instanceof Error) {
            return value.message || String(value);
        }
        try {
            return String(value);
        } catch (err) {
            return '[unprintable]';
        }
    }

    function recordError(message, stack) {
        var entry = {
            message: sanitizeText(message || 'Unknown error'),
            stack: sanitizeText(stack || ''),
            at: new Date().toISOString()
        };
        errorBuffer.push(entry);
        while (errorBuffer.length > MAX_ERRORS) {
            errorBuffer.shift();
        }
        maybeAutoReport(entry);
    }

    function maybeAutoReport(entry) {
        if (config.env !== 'prod') {
            return;
        }
        if (autoReportCount >= MAX_AUTO_REPORTS) {
            return;
        }
        var key = hashString(entry.message + '|' + entry.stack);
        if (seenHashes[key]) {
            return;
        }
        seenHashes[key] = true;
        autoReportCount++;

        var payload = {
            title: '[Auto] ' + entry.message.slice(0, 120),
            description: 'Automatically captured production exception.\n\n' + entry.message +
                (entry.stack ? '\n\n' + entry.stack : ''),
            diagnostics: buildDiagnostics(),
            screenshot_data_url: '',
            video_size_bytes: 0,
            auto_reported: true
        };
        submitReport(payload, { silent: true });
    }

    window.addEventListener('error', function (event) {
        var message = event.message || (event.error && event.error.message) || 'Uncaught error';
        var location = event.filename
            ? ' at ' + event.filename + ':' + event.lineno + ':' + event.colno
            : '';
        recordError(message + location, (event.error && event.error.stack) || '');
    });

    window.addEventListener('unhandledrejection', function (event) {
        var reason = event.reason;
        var message = reason && reason.message ? reason.message : safeString(reason);
        recordError('Unhandled promise rejection: ' + message, (reason && reason.stack) || '');
    });

    if (window.console && window.console.error) {
        var originalConsoleError = window.console.error;
        window.console.error = function () {
            var parts = [];
            for (var i = 0; i < arguments.length; i++) {
                parts.push(safeString(arguments[i]));
            }
            recordError('console.error: ' + parts.join(' '), '');
            return originalConsoleError.apply(window.console, arguments);
        };
    }

    // ------------------------------------------------------------------
    // Diagnostics
    // ------------------------------------------------------------------

    function buildDiagnostics() {
        var lines = [];
        lines.push('version: ' + config.version);
        lines.push('env: ' + config.env);
        lines.push('url: ' + sanitizeText(window.location.href));
        lines.push('viewport: ' + window.innerWidth + 'x' + window.innerHeight);
        lines.push('screen: ' + (window.screen ? window.screen.width + 'x' + window.screen.height : 'unknown'));
        lines.push('userAgent: ' + sanitizeText(navigator.userAgent));
        lines.push('language: ' + (navigator.language || 'unknown'));
        lines.push('recent errors (' + errorBuffer.length + '):');
        for (var i = 0; i < errorBuffer.length; i++) {
            lines.push('  [' + errorBuffer[i].at + '] ' + errorBuffer[i].message);
            if (errorBuffer[i].stack) {
                lines.push('    ' + errorBuffer[i].stack);
            }
        }
        return lines.join('\n');
    }

    // ------------------------------------------------------------------
    // Transport
    // ------------------------------------------------------------------

    function localFallbackUrl(payload) {
        var repo = config.repo || 'owner/repo';
        var body = (payload.description || '') + '\n\n' + (payload.diagnostics || '');
        return 'https://github.com/' + repo + '/issues/new' +
            '?title=' + encodeURIComponent(payload.title || '[Bug]') +
            '&body=' + encodeURIComponent(body);
    }

    function submitReport(payload, options) {
        options = options || {};
        var finish = options.onFinish || function () {};

        var xhr = new XMLHttpRequest();
        xhr.open('POST', config.endpoint, true);
        xhr.setRequestHeader('Content-Type', 'application/json');

        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) {
                return;
            }
            if (xhr.status >= 200 && xhr.status < 300) {
                var data = null;
                try {
                    data = JSON.parse(xhr.responseText);
                } catch (err) {
                    data = null;
                }
                if (data && data.issue_url) {
                    if (!options.silent) {
                        setStatus('Issue created: ' + data.issue_url, 'ok', data.issue_url);
                    }
                } else if (data && data.fallback_url) {
                    handleFallback(data.fallback_url, options);
                } else if (!options.silent) {
                    setStatus('Report submitted.', 'ok', '');
                }
            } else {
                handleFallback(localFallbackUrl(payload), options);
            }
            finish();
        };

        xhr.onerror = function () {
            handleFallback(localFallbackUrl(payload), options);
            finish();
        };

        xhr.send(JSON.stringify(payload));
    }

    function handleFallback(url, options) {
        if (options && options.silent) {
            return;
        }
        setStatus('No GitHub token is configured on the server. File the pre-filled issue:', 'warn', url);
        try {
            window.open(url, '_blank', 'noopener,noreferrer');
        } catch (err) {
            // Popup blocked; the visible link still works.
        }
    }

    // ------------------------------------------------------------------
    // Scoped styles
    // ------------------------------------------------------------------

    var STYLE_ID = 'bv-bug-report-style';
    var CSS = [
        '.bvbug-fab{position:fixed;right:14px;bottom:118px;z-index:90;display:inline-flex;align-items:center;gap:6px;',
        'padding:8px 10px;border-radius:999px;border:1px solid var(--border,#5a6f82);',
        'background:var(--surface-elevated,#202e3a);color:var(--text,#f3f6f8);cursor:pointer;opacity:.6;',
        'font:500 12px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;box-shadow:0 2px 10px rgba(0,0,0,.28);',
        'transition:opacity .15s ease,transform .15s ease}',
        '.bvbug-fab:hover,.bvbug-fab:focus{opacity:1;transform:translateY(-1px);outline:none}',
        '.bvbug-fab svg{width:16px;height:16px;display:block;flex:0 0 auto}',
        '.bvbug-fab-label{max-width:0;overflow:hidden;white-space:nowrap;transition:max-width .2s ease}',
        '.bvbug-fab:hover .bvbug-fab-label,.bvbug-fab:focus .bvbug-fab-label{max-width:96px}',
        '.bvbug-overlay{position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.55);display:flex;',
        'align-items:center;justify-content:center;padding:16px}',
        '.bvbug-modal{width:100%;max-width:560px;max-height:90vh;overflow:auto;box-sizing:border-box;',
        'background:var(--surface,#162028);color:var(--text,#f3f6f8);border:1px solid var(--border,#5a6f82);',
        'border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.5);',
        'font:400 13px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
        '.bvbug-head{display:flex;align-items:center;justify-content:space-between;gap:12px;',
        'padding:14px 16px;border-bottom:1px solid var(--border,#5a6f82)}',
        '.bvbug-head h2{margin:0;font-size:15px;font-weight:600}',
        '.bvbug-close{border:0;background:transparent;color:var(--text-muted,#b3c2ce);font-size:20px;',
        'line-height:1;cursor:pointer;padding:0 4px}',
        '.bvbug-close:hover{color:var(--text,#f3f6f8)}',
        '.bvbug-body{padding:16px;display:flex;flex-direction:column;gap:12px}',
        '.bvbug-field{display:flex;flex-direction:column;gap:6px;font-weight:600;color:var(--text-muted,#b3c2ce)}',
        '.bvbug-field input,.bvbug-field textarea{box-sizing:border-box;width:100%;padding:8px 10px;',
        'border-radius:8px;border:1px solid var(--border,#5a6f82);background:var(--bg,#0e1419);',
        'color:var(--text,#f3f6f8);font:400 13px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
        '.bvbug-field textarea{min-height:96px;resize:vertical}',
        '.bvbug-media{display:flex;flex-wrap:wrap;gap:8px}',
        '.bvbug-btn{padding:8px 12px;border-radius:8px;border:1px solid var(--border,#5a6f82);',
        'background:var(--surface-elevated,#202e3a);color:var(--text,#f3f6f8);cursor:pointer;',
        'font:500 12px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
        '.bvbug-btn:hover:not(:disabled){background:var(--hover,#293a49)}',
        '.bvbug-btn:disabled{opacity:.5;cursor:not-allowed}',
        '.bvbug-btn-primary{background:var(--accent,#9ec5ff);color:var(--accent-ink,#0b1624);border-color:var(--accent,#9ec5ff)}',
        '.bvbug-btn-primary:hover:not(:disabled){filter:brightness(1.05);background:var(--accent,#9ec5ff)}',
        '.bvbug-btn-danger{border-color:var(--danger-border,#f87171);color:var(--danger,#fda4af)}',
        '.bvbug-preview{display:flex;flex-wrap:wrap;gap:10px}',
        '.bvbug-thumb{position:relative;border:1px solid var(--border,#5a6f82);border-radius:8px;padding:6px;',
        'background:var(--bg,#0e1419);max-width:100%}',
        '.bvbug-thumb img{display:block;max-width:220px;max-height:140px;border-radius:4px}',
        '.bvbug-thumb video{display:block;max-width:220px;max-height:140px;border-radius:4px}',
        '.bvbug-video-meta{font-size:11px;color:var(--text-muted,#b3c2ce);margin:4px 0}',
        '.bvbug-remove{margin-top:4px;border:0;background:transparent;color:var(--danger,#fda4af);',
        'cursor:pointer;font-size:11px;padding:0}',
        '.bvbug-check{display:flex;align-items:flex-start;gap:8px;color:var(--text-muted,#b3c2ce);font-weight:400}',
        '.bvbug-check input{margin-top:2px}',
        '.bvbug-note{margin:0;min-height:18px;font-size:12px;color:var(--text-muted,#b3c2ce)}',
        '.bvbug-note.bvbug-ok{color:var(--success,#6ee7b7)}',
        '.bvbug-note.bvbug-warn{color:var(--warn,#fbbf24)}',
        '.bvbug-note a{color:var(--accent,#9ec5ff);word-break:break-all}',
        '.bvbug-foot{display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;',
        'border-top:1px solid var(--border,#5a6f82)}'
    ].join('');

    function injectStyles() {
        if (document.getElementById(STYLE_ID)) {
            return;
        }
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.type = 'text/css';
        style.appendChild(document.createTextNode(CSS));
        (document.head || document.documentElement).appendChild(style);
    }

    // ------------------------------------------------------------------
    // DOM helpers
    // ------------------------------------------------------------------

    function el(tag, className, text) {
        var node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text !== undefined && text !== null) {
            node.textContent = text;
        }
        return node;
    }

    function stopStream(stream) {
        if (!stream) {
            return;
        }
        try {
            var tracks = stream.getTracks();
            for (var i = 0; i < tracks.length; i++) {
                tracks[i].stop();
            }
        } catch (err) {
            // Already stopped.
        }
    }

    // ------------------------------------------------------------------
    // Widget state
    // ------------------------------------------------------------------

    var state = {
        screenshot: '',
        videoBytes: 0,
        videoUrl: '',
        recording: null
    };

    var overlay = null;
    var titleInput = null;
    var descInput = null;
    var diagInput = null;
    var previewEl = null;
    var noteEl = null;
    var submitBtn = null;
    var videoBtn = null;

    function setStatus(message, kind, url) {
        if (!noteEl) {
            return;
        }
        noteEl.textContent = '';
        noteEl.className = 'bvbug-note' + (kind ? ' bvbug-' + kind : '');
        noteEl.appendChild(document.createTextNode(message));
        if (url) {
            var link = el('a', null, ' ' + url);
            link.href = url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            noteEl.appendChild(link);
        }
    }

    function renderPreview() {
        if (!previewEl) {
            return;
        }
        previewEl.textContent = '';

        if (state.screenshot) {
            var shotWrap = el('div', 'bvbug-thumb');
            var img = el('img');
            img.src = state.screenshot;
            img.alt = 'Screenshot preview';
            var shotRemove = el('button', 'bvbug-remove', 'Remove screenshot');
            shotRemove.type = 'button';
            shotRemove.onclick = function () {
                state.screenshot = '';
                renderPreview();
            };
            shotWrap.appendChild(img);
            shotWrap.appendChild(shotRemove);
            previewEl.appendChild(shotWrap);
        }

        if (state.videoBytes > 0) {
            var videoWrap = el('div', 'bvbug-thumb');
            if (state.videoUrl) {
                var video = el('video');
                video.src = state.videoUrl;
                video.controls = true;
                video.muted = true;
                videoWrap.appendChild(video);
            }
            videoWrap.appendChild(el('div', 'bvbug-video-meta', 'Recording: ' + Math.round(state.videoBytes / 1024) + ' KB'));
            var videoRemove = el('button', 'bvbug-remove', 'Remove recording');
            videoRemove.type = 'button';
            videoRemove.onclick = function () {
                if (state.videoUrl) {
                    try {
                        URL.revokeObjectURL(state.videoUrl);
                    } catch (err) {
                        // Ignore.
                    }
                }
                state.videoUrl = '';
                state.videoBytes = 0;
                renderPreview();
            };
            videoWrap.appendChild(videoRemove);
            previewEl.appendChild(videoWrap);
        }
    }

    function updateVideoButton() {
        if (!videoBtn) {
            return;
        }
        videoBtn.textContent = state.recording ? 'Stop Recording' : 'Record Video';
        videoBtn.className = state.recording ? 'bvbug-btn bvbug-btn-danger' : 'bvbug-btn';
    }

    // ------------------------------------------------------------------
    // Screenshot + video capture
    // ------------------------------------------------------------------

    function captureScreenshot() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
            setStatus('Screen capture is not available in this browser.', 'warn', '');
            return;
        }
        setStatus('Choose a screen or window to capture…', '');
        navigator.mediaDevices.getDisplayMedia({ video: true }).then(function (stream) {
            var video = document.createElement('video');
            video.muted = true;
            video.playsInline = true;
            video.srcObject = stream;
            var grabbed = false;

            function grab() {
                if (grabbed) {
                    return;
                }
                grabbed = true;
                try {
                    var width = video.videoWidth || 1280;
                    var height = video.videoHeight || 720;
                    var canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    canvas.getContext('2d').drawImage(video, 0, 0, width, height);
                    state.screenshot = canvas.toDataURL('image/png');
                    stopStream(stream);
                    renderPreview();
                    setStatus('Screenshot attached.', 'ok', '');
                } catch (err) {
                    stopStream(stream);
                    setStatus('Could not capture a frame.', 'warn', '');
                }
            }

            video.onloadedmetadata = function () {
                try {
                    video.play();
                } catch (err) {
                    // Autoplay blocked; the timeout still grabs a frame.
                }
            };
            setTimeout(grab, 450);
        }).catch(function () {
            setStatus('Screen capture was cancelled or unavailable.', 'warn', '');
        });
    }

    function stopVideoRecording() {
        if (state.recording) {
            try {
                state.recording.stop();
            } catch (err) {
                // Already stopped.
            }
        }
    }

    function toggleVideoRecording() {
        if (state.recording) {
            stopVideoRecording();
            return;
        }
        if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
            setStatus('Screen recording is not available in this browser.', 'warn', '');
            return;
        }
        if (typeof window.MediaRecorder === 'undefined') {
            setStatus('Video recording is not supported in this browser.', 'warn', '');
            return;
        }
        setStatus('Choose a screen or window to record…', '');
        navigator.mediaDevices.getDisplayMedia({ video: true }).then(function (stream) {
            var chunks = [];
            var mimeType = '';
            try {
                if (window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
                    mimeType = 'video/webm;codecs=vp9';
                } else if (window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported('video/webm')) {
                    mimeType = 'video/webm';
                }
            } catch (err) {
                mimeType = '';
            }

            var recorder;
            try {
                recorder = mimeType
                    ? new window.MediaRecorder(stream, { mimeType: mimeType })
                    : new window.MediaRecorder(stream);
            } catch (err) {
                stopStream(stream);
                setStatus('Could not start recording.', 'warn', '');
                return;
            }

            var startedAt = Date.now();
            recorder.ondataavailable = function (event) {
                if (event.data && event.data.size > 0) {
                    chunks.push(event.data);
                }
            };
            recorder.onstop = function () {
                stopStream(stream);
                state.recording = null;
                updateVideoButton();
                var blob = new Blob(chunks, { type: 'video/webm' });
                state.videoBytes = blob.size;
                if (state.videoUrl) {
                    try {
                        URL.revokeObjectURL(state.videoUrl);
                    } catch (err) {
                        // Ignore.
                    }
                }
                try {
                    state.videoUrl = URL.createObjectURL(blob);
                } catch (err) {
                    state.videoUrl = '';
                }
                renderPreview();
                setStatus('Recording attached (' + Math.round((Date.now() - startedAt) / 1000) + 's).', 'ok', '');
            };

            state.recording = recorder;
            try {
                recorder.start();
            } catch (err) {
                state.recording = null;
                stopStream(stream);
                setStatus('Could not start recording.', 'warn', '');
                return;
            }
            updateVideoButton();
            setStatus('Recording… stops automatically after 20 seconds.', '');
            setTimeout(function () {
                if (state.recording === recorder) {
                    try {
                        recorder.stop();
                    } catch (err) {
                        // Already stopped.
                    }
                }
            }, 20000);
        }).catch(function () {
            setStatus('Screen recording was cancelled or unavailable.', 'warn', '');
        });
    }

    // ------------------------------------------------------------------
    // Modal
    // ------------------------------------------------------------------

    function resetState() {
        stopVideoRecording();
        if (state.videoUrl) {
            try {
                URL.revokeObjectURL(state.videoUrl);
            } catch (err) {
                // Ignore.
            }
        }
        state.screenshot = '';
        state.videoBytes = 0;
        state.videoUrl = '';
        state.recording = null;
    }

    function closeModal() {
        resetState();
        if (overlay && overlay.parentNode) {
            overlay.parentNode.removeChild(overlay);
        }
        overlay = null;
        titleInput = null;
        descInput = null;
        diagInput = null;
        previewEl = null;
        noteEl = null;
        submitBtn = null;
        videoBtn = null;
    }

    function openModal() {
        if (overlay) {
            return;
        }

        overlay = el('div', 'bvbug-overlay');
        var modal = el('div', 'bvbug-modal');
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-label', 'Report Bug');

        var head = el('div', 'bvbug-head');
        head.appendChild(el('h2', null, 'Report Bug'));
        var closeBtn = el('button', 'bvbug-close', '\u00d7');
        closeBtn.type = 'button';
        closeBtn.setAttribute('aria-label', 'Close bug report');
        closeBtn.onclick = closeModal;
        head.appendChild(closeBtn);

        var body = el('div', 'bvbug-body');

        var titleField = el('label', 'bvbug-field', 'Title');
        titleInput = el('input');
        titleInput.type = 'text';
        titleInput.placeholder = 'Short summary of the problem';
        titleField.appendChild(titleInput);

        var descField = el('label', 'bvbug-field', 'Description / Steps to reproduce');
        descInput = el('textarea');
        descInput.placeholder = 'What happened? What did you expect? Steps to reproduce…';
        descField.appendChild(descInput);

        var media = el('div', 'bvbug-media');
        var shotBtn = el('button', 'bvbug-btn', 'Capture Screenshot');
        shotBtn.type = 'button';
        shotBtn.onclick = captureScreenshot;
        videoBtn = el('button', 'bvbug-btn', 'Record Video');
        videoBtn.type = 'button';
        videoBtn.onclick = toggleVideoRecording;
        media.appendChild(shotBtn);
        media.appendChild(videoBtn);

        previewEl = el('div', 'bvbug-preview');

        var check = el('label', 'bvbug-check');
        diagInput = el('input');
        diagInput.type = 'checkbox';
        diagInput.checked = true;
        check.appendChild(diagInput);
        check.appendChild(el('span', null, 'Include diagnostics (version, build env, viewport, browser, and the last 20 sanitized console errors)'));

        noteEl = el('p', 'bvbug-note');

        body.appendChild(titleField);
        body.appendChild(descField);
        body.appendChild(media);
        body.appendChild(previewEl);
        body.appendChild(check);
        body.appendChild(noteEl);

        var foot = el('div', 'bvbug-foot');
        var cancelBtn = el('button', 'bvbug-btn', 'Cancel');
        cancelBtn.type = 'button';
        cancelBtn.onclick = closeModal;
        submitBtn = el('button', 'bvbug-btn bvbug-btn-primary', 'Submit');
        submitBtn.type = 'button';
        submitBtn.onclick = function () {
            var title = titleInput.value.trim();
            var description = descInput.value.trim();
            if (!title && !description) {
                setStatus('Add a title or description first.', 'warn', '');
                return;
            }
            var payload = {
                title: sanitizeText(title || 'Bug report'),
                description: sanitizeText(description),
                diagnostics: diagInput.checked ? buildDiagnostics() : '',
                screenshot_data_url: state.screenshot || '',
                video_size_bytes: state.videoBytes || 0,
                auto_reported: false
            };
            submitBtn.disabled = true;
            setStatus('Submitting…', '');
            submitReport(payload, {
                onFinish: function () {
                    if (submitBtn) {
                        submitBtn.disabled = false;
                    }
                }
            });
        };
        foot.appendChild(cancelBtn);
        foot.appendChild(submitBtn);

        modal.appendChild(head);
        modal.appendChild(body);
        modal.appendChild(foot);
        overlay.appendChild(modal);

        overlay.onclick = function (event) {
            if (event.target === overlay) {
                closeModal();
            }
        };
        document.addEventListener('keydown', onKeyDown);

        document.body.appendChild(overlay);
        renderPreview();
        titleInput.focus();
    }

    function onKeyDown(event) {
        if (event.key === 'Escape' && overlay) {
            document.removeEventListener('keydown', onKeyDown);
            closeModal();
        }
    }

    // ------------------------------------------------------------------
    // Bootstrap
    // ------------------------------------------------------------------

    function bugIcon() {
        var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '1.8');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', 'M8 2l1.5 2.5M16 2l-1.5 2.5M12 20a5 5 0 0 0 5-5v-3a5 5 0 0 0-10 0v3a5 5 0 0 0 5 5zM3 9h2m14 0h2M3 15h2m14 0h2M7 21l1.5-2M17 21l-1.5-2M12 12v5');
        svg.appendChild(path);
        return svg;
    }

    function mount() {
        injectStyles();
        var fab = el('button', 'bvbug-fab');
        fab.type = 'button';
        fab.setAttribute('aria-label', 'Report Bug');
        fab.setAttribute('title', 'Report Bug');
        fab.appendChild(bugIcon());
        fab.appendChild(el('span', 'bvbug-fab-label', 'Report Bug'));
        fab.onclick = openModal;
        document.body.appendChild(fab);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mount);
    } else {
        mount();
    }

    // Expose a tiny API for hosts that want to open the reporter programmatically.
    window.BugReport = {
        open: openModal,
        close: closeModal,
        sanitize: sanitizeText,
        recordError: recordError
    };
})();
