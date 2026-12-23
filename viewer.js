"use strict";

const DEBUG = !(this.chrome?.runtime?.getURL);
function getURL(url) {
	return DEBUG ? url : chrome.runtime.getURL(url);
}
function L(name, subst) {
	return DEBUG ? name+subst : chrome.i18n.getMessage(name, subst);
}

let optionsLoaded = false;
let options = { // defaults
	scrollSpeed: 1,
	scrollReverse: false,
	pixelatedScale: 4,
	middleClickAction: "pan",
	margin: 50,
	minimapEnabled: true,
	minimapSize: 1,
	minimapPosition: "bottom",
	toolbarOrientation: "horizontal",
	toolbarPosition: "bottom",
	accentColor: "#a7ff8e",
	viewerKeybinds: {
		"moveUp":    ["ArrowUp",    "KeyK", "KeyW"],
		"moveDown":  ["ArrowDown",  "KeyJ", "KeyS"],
		"moveLeft":  ["ArrowLeft",  "KeyH", "KeyA"],
		"moveRight": ["ArrowRight", "KeyL", "KeyD"],
		"zoomCycle": ["Space", "KeyC"],
		"zoom1Real": ["Backquote"],
		"zoom1": ["Digit1"],
		"zoom2": ["Digit2"],
		"zoom3": ["Digit3"],
		"zoom4": ["Digit4"],
		"zoomFit": ["KeyV"],
		"zoomIn":  ["Equal", "NumpadAdd"],
		"zoomOut": ["Minus", "NumpadSubtract"],
		"mirrorX": ["KeyZ"],
		"mirrorY": ["KeyX"],
		"rotateLeft":  ["KeyQ"],
		"rotateRight": ["KeyE"],
		"resetTransform": ["KeyR"],
		"fullscreen": ["KeyF", "F11"]
	},
	mediaKeybinds: {
		"togglePlayPause": ["Space", "MediaPlayPause"],
		"volumeUp":   ["ArrowUp"],
		"volumeDown": ["ArrowDown"],
		"seekBack":    ["ArrowLeft"],
		"seekForward": ["ArrowRight"],
		"frameBack":    ["Comma"],
		"frameForward": ["Period"],
		"speedSlower": ["BracketLeft"],
		"speedFaster": ["BracketRight"],
		"loop": ["KeyL"],
		"mute": ["KeyM"]
	}
};
const optionsOnChange = [];
function loadOptions() {
	if(DEBUG)
		return;
	chrome.storage.sync.get(options, o => {
		console.log("options loaded");
		optionsLoaded = true;
		options = o;
		optionsOnChange.forEach(cb => cb());
		_pivotedKeybinds = {};
	});
}

let _pivotedKeybinds = {};
function getKeybinds(section) {
	if(_pivotedKeybinds[section])
		return _pivotedKeybinds[section];

	const pivoted = Object.fromEntries(Object.entries(options[section]).flatMap(
		([k, v]) => v.map(v => [v, k])
	));
	_pivotedKeybinds[section] = pivoted;
	return pivoted;
}

function makeIcon(name) {
	const ns = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(ns, "svg");
	svg.setAttribute("viewBox", "0 0 24 24");
	const use = document.createElementNS(ns, "use");
	if(name) {
		svg.classList.add("v_icon_" + name);
		use.setAttribute("href", "#i_" + name);
	}
	svg.append(use);
	return svg;
}
class Tooltip {
	constructor(parent) {
		this.tooltip = createElement("div");
		this.tooltip.id = "tooltip";
		this.parent = parent;
		parent.append(this.tooltip);
	}
	show(content, time = 500, mouseX = null, mouseY = null, center = false) {
		clearTimeout(this.hideTooltipTimeout);
		this.tooltip.replaceChildren(content);
		if(typeof mouseX == "number" && typeof mouseY == "number") {
			this.tooltip.style.top = (mouseY > this.parent.clientHeight/2 ? mouseY - this.tooltip.offsetHeight - 20 : mouseY + 20) + "px";
			if(center)
				this.tooltip.style.left = mouseX - Math.round(this.tooltip.offsetWidth/2) + "px";
			else
				this.tooltip.style.left = (mouseX > this.parent.clientWidth/2 ? mouseX - this.tooltip.offsetWidth - 20 : mouseX + 20) + "px";
			this.tooltip.style.right = "unset";
		} else {
			this.tooltip.style.top = "20%";
			this.tooltip.style.left = "0";
			this.tooltip.style.right = "0";
		}
		this.tooltip.classList.toggle("visible", true);
		if(time)
			this.hideTooltipTimeout = setTimeout(() => this.hide(), time);
	}
	hide() {
		clearTimeout(this.hideTooltipTimeout);
		this.tooltip.classList.toggle("visible", false);
	}
}
class Button {
	constructor(icon, tooltip, onclick, refresh) {
		this.button = createElement("button");
		this.button.classList.add("icon-button");
		if(icon instanceof Array)
			for(const i of icon)
				this.button.append(makeIcon(i));
		else
			this.button.append(makeIcon(icon));

		if(tooltip)
			this.button.title = tooltip;

		this.button.onclick = onclick.bind(this);
		this._refresh = refresh?.bind(this);
	}
	refresh(...args) {
		return this._refresh?.(...args);
	}
}
class Slider {
	constructor(oninput, refresh, min = 0, max = 1, step = 0.01, datalist) {
		this.button = createElement("input");
		this.button.classList.add("slider");
		this.button.type = "range";
		this.button.min = min;
		this.button.max = max;
		this.button.step = step;
		this.button.oninput = oninput.bind(this);
		if(datalist)
			this.button.setAttribute("list", datalist);
		this._refresh = refresh?.bind(this);
	}
	refresh(...args) {
		return this._refresh?.(...args);
	}
}
class Toolbar {
	constructor(tbContainer, buttons, embedded = false) {
		this.buttons = buttons;
		this.embedded = embedded;
		this.tbContainer = tbContainer;
		this.tbContainer.classList.add("icon-button", "toolbarcontainer");
		this.toolbar = createElement("div");
		this.toolbar.classList.add("toolbar");
		if(embedded)
			this.toolbar.classList.add("embedded");
		this.tbContainer.append(this.toolbar);
		if(!embedded)
			this.tbContainer.append(makeIcon("morehoriz"));

		for(const b of this.buttons) {
			if(b === "|")
				this.toolbar.append(createElement("hr"));
			else {
				this.toolbar.append(b.button);
				b.button.addEventListener("click", this.refresh.bind(this));
			}
		}
	}
	refresh() {
		for(const b of this.buttons)
			if(b !== "|")
				b.refresh();
	}
}
class VideoControls {
	updatePostion() {
		const dur = this.video.duration;
		const hideProgress = dur === Infinity && this.video.seekable.length == 0;
		this.progress.classList.toggle("hidden", hideProgress);
		if(!hideProgress)
			this.progress.style.setProperty("--position", (dur === Infinity ? 1 : this.video.currentTime / dur) * 100 + "%");
		this.time.textContent = formatTime(this.video.currentTime)
			+ (dur === Infinity ? "" : " / " + formatTime(dur));
	}
	updateBufferedRanges() {
		const duration = this.video.duration;
		const r = [];
		for(let i = 0; i < this.video.buffered.length; i++) {
			const start = this.video.buffered.start(i) / duration * 100;
			const end   = this.video.buffered.end(i) / duration * 100;
			r.push(`transparent ${start}%, var(--ranges-c) ${start}%, var(--ranges-c) ${end}%, transparent ${end}%,`);
		}
		this.progress.style.setProperty("--ranges",
			`linear-gradient(to right, transparent, ${r.join("")} transparent)`);
	}
	updatePlayState() {
		this.play.refresh();
	}
	updateVolume() {
		this.volume.refresh();
		this.volumeContainer.classList.toggle("muted", this.video.muted || !this.video.volume);
		const noWebkitAudio = this.video.webkitAudioDecodedByteCount === 0
			&& this.video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA;
		const noMozAudio    = this.video.mozHasAudio === false;
		const noAudioTracks = !!(this.video.audioTracks && this.video.audioTracks.length === 0);
		this.volumeContainer.classList.toggle("disabled", noMozAudio || noAudioTracks || noWebkitAudio);
	}
	updateSpeed() {
		this.speed.refresh();
		this.speedContainer.classList.toggle("on", this.video.playbackRate !== (this.video.defaultPlaybackRate || 1));
	}
	updateBufferingState() {
		const playBuffering = this.video.networkState === HTMLMediaElement.NETWORK_LOADING
			&& this.video.readyState <= HTMLMediaElement.HAVE_CURRENT_DATA
			&& !this.video.paused;
		this.spinner.classList.toggle("visible", playBuffering || this.video.seeking);
	}
	showCenterTooltip(icon, time = 700) {
		clearTimeout(this.centerTooltipTimeout);
		this.centerTooltip.querySelector("use").setAttribute("href", "#i_" + icon);
		this.centerTooltip.classList.toggle("visible", true);
		this.centerTooltipTimeout = setTimeout(() => {
			this.centerTooltip.classList.toggle("visible", false);
		}, time);
	}
	/** @param {HTMLVideoElement} video
	  * @param {Tooltip} tooltip */
	constructor(video, parent, tooltip) {
		this.video = video;
		this.controls = createElement("div");
		this.controls.id = "controls";

		// Play
		this.play = new Button(["play", "pause"], null, () => {
			this.mediaActions?.togglePlayPause.action();
		}, function() {
			this.button.classList.toggle("paused", video.paused);
		});
		this.controls.append(this.play.button);

		// Time
		this.time = createElement("div");
		this.time.id = "time";
		this.controls.append(this.time);

		// Progress bar
		this.progress = createElement("div");
		this.progress.id = "progress";
		{
			const bar = createElement("div");
			bar.id = "bar";
			this.progress.append(bar);
		}
		const progress = this.progress;
		this.progress.addEventListener("pointermove", e => {
			const r = progress.getBoundingClientRect();
			const pos = Math.max(0, Math.min((e.clientX - r.left) / r.width, 1));
			tooltip.show(formatTime(pos * video.duration), 0, r.left + pos * r.width, r.top, true);
		});
		this.progress.addEventListener("pointerleave", () => tooltip.hide());
		this.controls.append(this.progress);
		this.progress.addEventListener("pointerdown", down => {
			if(!down.isPrimary || down.button !== 0)
				return;
			const wasPaused = video.paused;
			if(!wasPaused)
				video.pause();
			let duration = video.duration;
			if(duration === Infinity)
				duration = video.currentTime;
			const r = progress.getBoundingClientRect();
			const getPos = x => Math.max(0, Math.min((x - r.left) / r.width, 1)) * duration;
			video.currentTime = getPos(down.clientX);
			const abort = new AbortController();
			window.addEventListener("pointermove", move => {
				if(move.pointerId !== down.pointerId)
					return;
				video.currentTime = getPos(move.clientX);
			}, {signal: abort.signal});
			function stopMove(up) {
				if(up.pointerId !== down.pointerId)
					return;
				abort.abort();
				if(!wasPaused)
					video.play();
			}
			window.addEventListener("pointerup", stopMove, {signal: abort.signal});
			window.addEventListener("pointercancel", stopMove, {signal: abort.signal});
		});

		// Volume
		this.volumeContainer = createElement("div");
		this.volumeContainer.append(makeIcon("volume_off"), makeIcon("volume_up"));
		this.controls.append(this.volumeContainer);
		this.volumeContainer.addEventListener("click", click => {
			if(click.target !== this.volumeContainer)
				return;
			video.muted = !video.muted;
		});
		this.volumeContainer.addEventListener("wheel", e => {
			let change = -e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1/400 : 0.1);
			change = Math.max(-0.1, Math.min(change, 0.1));
			video.muted = false;
			video.volume = Math.max(0, Math.min(video.volume + change, 1));
		});
		this.volume = new Toolbar(this.volumeContainer, [
			new Slider(function() {
				video.muted = false;
				video.volume = this.button.valueAsNumber;
			}, function() {
				this.button.valueAsNumber = video.volume;
			})
		], true);
		this.volume.toolbar.classList.add("vertical", "bottom");

		// Speed
		this.speedContainer = createElement("div");
		this.speedContainer.title = L("playback_speed");
		this.speedContainer.append(makeIcon("speed"));
		this.controls.append(this.speedContainer);
		this.speedContainer.addEventListener("click", click => {
			if(click.target !== this.speedContainer && click.target.tagName !== "LABEL")
				return;
			video.playbackRate = video.defaultPlaybackRate || 1;
		});
		this.speedContainer.addEventListener("wheel", e => {
			let change = -e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1/400 : 0.1);
			change = Math.max(-0.25, Math.min(change, 0.25));
			video.playbackRate = Math.max(0.25, Math.min(video.playbackRate + change, 5));
		});
		const datalist = createElement("datalist");
		datalist.id = "speed_datalist";
		[0.5, 0.75, 1, 1.25, 1.5, 2].forEach(v => {
			const option = createElement("option");
			option.value = Math.log10(v).toFixed(3);
			datalist.append(option);
		});
		const label = createElement("label");
		this.speed = new Toolbar(this.speedContainer, [
			{button: label, refresh() {
				label.textContent = video.playbackRate.toFixed(2);
			}},
			new Slider(function() {
				video.playbackRate = Math.pow(10, this.button.valueAsNumber);
			}, function() {
				this.button.valueAsNumber = Math.log10(video.playbackRate);
			}, Math.log10(0.25).toFixed(3), Math.log10(5).toFixed(3), 0.001, datalist.id),
			new Button("ear", L("dont_preserve_pitch"), function() {
				video.preservesPitch = !video.preservesPitch;
			}, function() {
				this.button.classList.toggle("on", !video.preservesPitch);
			})
		], true);
		this.speed.toolbar.classList.add("vertical", "bottom");
		this.speed.toolbar.append(datalist);

		// PiP
		if(document.pictureInPictureEnabled) {
			const pipButton = new Button("pip", L("picture_in_picture"), () => {
				if(document.pictureInPictureElement)
					document.exitPictureInPicture();
				else
					video.requestPictureInPicture();
			}, function() {
				this.button.classList.toggle("on", document.pictureInPictureElement !== null);
			});
			this.controls.append(pipButton.button);
			video.addEventListener("enterpictureinpicture", pipButton.refresh.bind(pipButton));
			video.addEventListener("leavepictureinpicture", pipButton.refresh.bind(pipButton));
		}

		// Full screen
		this.controls.append(new Button("fullscreen", L("a_fullscreen"), () => {
			this.viewerActions?.fullscreen.action();
		}).button);

		// Buffering spinner
		this.spinner = createElement("div");
		this.spinner.id = "spinner";
		parent.append(this.spinner);

		// Center action tooltip
		this.centerTooltip = createElement("div");
		this.centerTooltip.id = "center-tooltip";
		this.centerTooltip.append(makeIcon());
		parent.append(this.centerTooltip);

		video.addEventListener("timeupdate",     this.updatePostion.bind(this));
		video.addEventListener("durationchange", this.updatePostion.bind(this));
		video.addEventListener("seeking",        this.updatePostion.bind(this));

		video.addEventListener("progress",       this.updateBufferedRanges.bind(this));
		video.addEventListener("durationchange", this.updateBufferedRanges.bind(this));
		// FF misses the last durationchange
		video.addEventListener("canplaythrough", this.updateBufferedRanges.bind(this));

		video.addEventListener("play",  this.updatePlayState.bind(this));
		video.addEventListener("pause", this.updatePlayState.bind(this));

		video.addEventListener("volumechange", this.updateVolume.bind(this));
		video.addEventListener("canplay",      this.updateVolume.bind(this)); // updates noWebkitAudio

		video.addEventListener("ratechange", this.updateSpeed.bind(this));

		const _updateBufferingState = this.updateBufferingState.bind(this);
		//setInterval(_updateBufferingState, 50);
		video.addEventListener("play",  _updateBufferingState);
		video.addEventListener("pause", _updateBufferingState);
		// on networkState change:
		video.addEventListener("loadstart", _updateBufferingState);
		video.addEventListener("suspend",   _updateBufferingState);
		video.addEventListener("abort",     _updateBufferingState);
		video.addEventListener("error",     _updateBufferingState);
		// on readyState change:
		video.addEventListener("loadeddata", _updateBufferingState);
		video.addEventListener("canplay",    _updateBufferingState);
		video.addEventListener("waiting",    _updateBufferingState);
		// on video.seeking change:
		video.addEventListener("seeking", _updateBufferingState);
		video.addEventListener("seeked",  _updateBufferingState);

		this.updatePostion();
		this.updateBufferedRanges();
		this.updatePlayState();
		this.updateVolume();
		this.updateSpeed();
		this.updateBufferingState();

		parent.append(this.controls);
	}
}

/** @param {HTMLVideoElement} video 
 *  @param {Tooltip} tooltip */
function makeMediaActions(video, isAudio = false, tooltip, controls = false) {
	const div = createElement("div");
	div.classList.add("media-action");
	function showTooltip(text, time = 1000) {
		div.textContent = text;
		tooltip.show(div, time);
	}
	function isUnseekable() { // when a livestream ends it becomes unseekable (chrome quirk)
		return video.seekable.length == 0 || video.seekable.end(0) == 0;
	}
	function changeVolume(d) {
		if(video.muted) {
			video.muted = false;
			video.volume = 0;
		}
		video.volume = Math.max(0, Math.min(Math.round((video.volume + d) * 100) / 100, 1));
		showTooltip(`Volume: ${Math.round(video.volume * 100)}%`);
	}
	function changeSpeed(dir = 1) {
		let rate = video.playbackRate ?? 1;
		rate = Math.round((rate + 0.1*dir) * 20) / 20; // round to 0.05
		try {
			video.playbackRate = rate;
			showTooltip("Speed: " + video.playbackRate.toFixed(2));
		} catch(e) {
			console.log(`Error changing playbackRate to ${rate}:`, e);
		}
	}
	function seekRelative(secs, millis = false) {
		if(isUnseekable()) { // TODO: use video.playbackRate=16 and mute
			showTooltip(L("media_unseekable"), 2000);
			return;
		}
		video.currentTime += secs;
		showTooltip(`${formatTime(video.currentTime, millis)} / ${formatTime(video.duration, millis)}`, 750);
	}
	function seekFrame(dir = 1) {
		if(isAudio) {
			seekRelative(dir * 1);
			return;
		}
		video.pause();
		seekRelative(dir/(video._detectedFramerate || 60), true);
	}
	return {
		togglePlayPause: {action() {
			// reload if there is an error
			// third_party/blink/renderer/modules/media_controls/elements/media_control_play_button_element.cc
			if(video.error) {
				showTooltip(L("reloading_media_due_to_error"), 2000);
				console.log("Reloading media due to an error:", video.error);
				video.load();
			} else if(video.paused) {
				video.play();
				if(controls)
					controls.showCenterTooltip("play");
			} else {
				video.pause();
				if(controls)
					controls.showCenterTooltip("pause");
			}
		}},
		volumeUp:   {action() { changeVolume(0.1);  }, repeat: true},
		volumeDown: {action() { changeVolume(-0.1); }, repeat: true},
		seekForward: {action() { seekRelative(5);  }, repeat: true},
		seekBack:    {action() { seekRelative(-5); }, repeat: true},
		frameForward: {action() { seekFrame(1);  }, repeat: true},
		frameBack:    {action() { seekFrame(-1); }, repeat: true},

		speedFaster: {action() { changeSpeed(1); }, repeat: true},
		speedSlower: {action() { changeSpeed(-1); }, repeat: true},
		loop: {action() { video.loop = !video.loop;   showTooltip("Loop: " + (video.loop ? "Yes" : "No")) }},
		mute: {action() { video.muted = !video.muted; showTooltip(video.muted ? "Muted" : "Unmuted") }},
	};
}

/** @param {(HTMLImageElement|SVGSVGElement|HTMLVideoElement)} image */
function imageViewer(image) {
	const container = document.body;
	container.id = "container";
	let containerWidth  = container.clientWidth;
	let containerHeight = container.clientHeight;
	const isSVG = image.id === "svg";
	const isVideo = image.nodeName === "VIDEO";
	if(isVideo)
		image.controls = false;

	optionsOnChange.push(() => {
		document.documentElement.style.setProperty("--accent", options.accentColor);
		minimap.resize();
		clampAndRefresh();
	});

	const tooltip = new Tooltip(document.documentElement);

	// cache naturalW/H because firefox resets them to 0 if image loading is interrupted
	let naturalWidth  = image.videoWidth ?? image.naturalWidth;
	let naturalHeight = image.videoHeight ?? image.naturalHeight;
	function updateNaturalSize() {
		const newNWidth  = image.videoWidth ?? image.naturalWidth;
		const newNHeight = image.videoHeight ?? image.naturalHeight;
		if(!newNWidth || !newNHeight)
			return;
		if(newNWidth === naturalWidth && newNHeight === naturalHeight)
			return;
		console.log("old size:", naturalWidth, naturalHeight);
		console.log("updating natural size:", newNWidth, newNHeight);
		const scale = aabb.width / aabb.naturalWidth;
		const wasNotZoomedIn = aabb.width <= getFitWidth();
		naturalWidth  = newNWidth;
		naturalHeight = newNHeight;
		aabb.width = aabb.naturalWidth * scale;
		if(wasNotZoomedIn && aabb.width > getFitWidth())
			zoom(getFitWidth(), null, null, true);
		else
			clampAndRefresh(true);
		minimap.resize();
		setTitle();
	}
	function setTitle() {
		const svgTitle = isSVG && image.shadowRoot?.firstElementChild?.querySelector(":scope > title")?.textContent;
		document.title = `${svgTitle || getFilename()} (${
			svgTitle ? "SVG, " : ""
		}${Math.round(naturalWidth)}×${Math.round(naturalHeight)})`;
	}
	setTitle();

	const aabb = { // abstract image dimensions to allow rotation
		WHSwapped: false, // true if rotated 90/270 deg
		_rotation: 0,
		// cache requested size to prevent fp/rounding errors
		_reqWidth: 10,
		_reqHeight: 10,
		_reqTop: null,
		_reqLeft: null,
		get rotation() {
			return this._rotation;
		},
		set rotation(r) {
			this._rotation = r;
			this.WHSwapped = !!(r % 2);
			this._reqTop  = null;
			this._reqLeft = null;
		},

		get naturalWidth() {
			return this.WHSwapped ? naturalHeight : naturalWidth;
		},
		get naturalHeight() {
			return this.WHSwapped ? naturalWidth : naturalHeight;
		},

		get width() {
			return this.WHSwapped ? this._reqHeight : this._reqWidth;
		},
		get height() {
			return this.WHSwapped ? this._reqWidth : this._reqHeight;
		},
		set width(w) {
			this._reqWidth  = this.WHSwapped ? w * (naturalWidth / naturalHeight) : w;
			this._reqHeight = this.WHSwapped ? w : w * (naturalHeight / naturalWidth);
			container.style.setProperty("--image-width", this._reqWidth + "px");
		},
		set height(h) {
			this._reqWidth  = this.WHSwapped ? h : h * (naturalWidth / naturalHeight);
			this._reqHeight = this.WHSwapped ? h * (naturalHeight / naturalWidth) : h;
			container.style.setProperty("--image-width", this._reqWidth + "px");
		},

		get top() {
			return this._reqTop ?? (image.offsetTop - (this.WHSwapped ? (this._reqWidth - this._reqHeight)/2 : 0));
		},
		get left() {
			return this._reqLeft ?? (image.offsetLeft - (this.WHSwapped ? (this._reqHeight - this._reqWidth)/2 : 0));
		},
		set top(t) {
			this._reqTop = t;
			const dpr = window.devicePixelRatio;
			container.style.setProperty("--image-top",
				Math.floor((this.WHSwapped ? t + (this._reqWidth - this._reqHeight)/2 : t) * dpr) / dpr + "px");
		},
		set left(l) {
			this._reqLeft = l;
			const dpr = window.devicePixelRatio;
			container.style.setProperty("--image-left",
				Math.floor((this.WHSwapped ? l + (this._reqHeight - this._reqWidth)/2 : l) * dpr) / dpr + "px");
		}
	}

	let mirrorX = false;
	let mirrorY = false;

	let zoomedOut = false;

	let velX = 0;
	let velY = 0;

	let videoControls;
	if(isVideo)
		videoControls = new VideoControls(image, document.documentElement, tooltip);

	// KeyboardEvent.repeat is always false on FF X11 if MOZ_USE_XINPUT2=1
	// https://bugzilla.mozilla.org/show_bug.cgi?id=1594003
	const _keysHeld = new Set(); // workaround for the firefox .repeat bug
	function keyRepeatSmooth(down, action, accel = 2, vMax = 4) {
		if(down.repeat || _keysHeld.has(down.code))
			return;
		let v = 1;
		let prevTS = 0;
		function onFrame(timestamp) {
			if(prevTS === null)
				return;
			if(prevTS !== 0) {
				const dt = (timestamp - prevTS) / 1000;
				action(dt*v, down);
				v = Math.min(v + accel*dt, vMax);
			}
			prevTS = timestamp;
			requestAnimationFrame(onFrame);
		}
		requestAnimationFrame(onFrame);
		_keysHeld.add(down.code);

		function onUp(up) {
			if(up.code !== down.code)
				return;
			prevTS = null;
			document.removeEventListener("keyup", onUp);
			_keysHeld.delete(down.code);
		}
		document.addEventListener("keyup", onUp);
	}
	const viewerActions = {
		moveUp: {action: down =>
			keyRepeatSmooth(down, dt => { aabb.top += dt*containerHeight*1.5; clampAndRefresh(); showUi(); })},
		moveDown: {action: down =>
			keyRepeatSmooth(down, dt => { aabb.top -= dt*containerHeight*1.5; clampAndRefresh(); showUi(); })},
		moveLeft: {action: down =>
			keyRepeatSmooth(down, dt => { aabb.left += dt*containerWidth*1.5; clampAndRefresh(); showUi(); })},
		moveRight: {action: down =>
			keyRepeatSmooth(down, dt => { aabb.left -= dt*containerWidth*1.5; clampAndRefresh(); showUi(); })},

		zoomCycle: {action: cycleZoom},
		zoom1Real: {action: () => zoom(aabb.naturalWidth / window.devicePixelRatio)},
		zoom1: {action: () => zoom(aabb.naturalWidth)},
		zoom2: {action: () => zoom(aabb.naturalWidth * 2)},
		zoom3: {action: () => zoom(aabb.naturalWidth * 3)},
		zoom4: {action: () => zoom(aabb.naturalWidth * 4)},
		zoomFit: {action: () => zoom(getFitWidth())},
		zoomIn:  {action: down => keyRepeatSmooth(down, dt => zoomRelative(dt * 2, 2))},
		zoomOut: {action: down => keyRepeatSmooth(down, dt => zoomRelative(dt * -2, 2))},

		mirrorX: {action() { mirrorX = !mirrorX; updateTransform(); }},
		mirrorY: {action() { mirrorY = !mirrorY; updateTransform(); }},
		rotateLeft:  {action() { aabb.rotation = (aabb.rotation-1) % 4; updateTransform(true); }},
		rotateRight: {action() { aabb.rotation = (aabb.rotation+1) % 4; updateTransform(true); }},
		resetTransform: {action() { mirrorX = false; mirrorY = false; aabb.rotation = 0; updateTransform(true); }},

		fullscreen: {action() {
			if(document.fullscreenElement)
				document.exitFullscreen();
			else
				document.documentElement.requestFullscreen();
		}, get state() { return document.fullscreenElement; }}
	};
	const mediaActions = isVideo ? makeMediaActions(image, false, tooltip, videoControls) : null;
	if(isVideo) {
		videoControls.viewerActions = viewerActions;
		videoControls.mediaActions  = mediaActions;
	}
	document.addEventListener("keydown", down => {
		if(down.altKey || down.ctrlKey || down.metaKey)
			return;
		if(isVideo || down.code == "Tab" || down.code == "F11")
			down.preventDefault();
		// preventDefault prevent double events on the video page
		// if preventDefault isn't called, media_document.cc redirects the event to the MediaElement
		// default keybinds for MediaControls: https://source.chromium.org/chromium/chromium/src/+/main:third_party/blink/renderer/modules/media_controls/media_controls_impl.cc#:~:text=DynamicTo%3CKeyboardEvent%3E(event)%3B

		let action;
		if(isVideo)
			action = mediaActions[getKeybinds("mediaKeybinds")[down.code]];
		action ??= viewerActions[getKeybinds("viewerKeybinds")[down.code]];
		if(!action)
			return;

		if(down.repeat && !action.repeat)
			return;
		action.action(down);
		toolbar.refresh();
		showUi();
	});

	function showZoomTooltip(mouseX = null, mouseY = null) {
		let isSnap = false;
		let icon = null;
		for(const s of snapDefs) {
			if(aabb.width === s.w) {
				if(typeof s.label == "string") {
					isSnap = true;
					if(s.label.length)
						icon = s.label;
				}
				break;
			}
		}
		let percent = (aabb.width / aabb.naturalWidth).toLocaleString(undefined, {style: "percent"});

		const div = createElement("div");
		div.classList.add("zoom-percent");
		if(isSnap)
			div.classList.add("snap");
		const span = createElement("span");
		span.textContent = percent;
		div.append(span);
		if(icon) {
			const small = createElement("small");
			small.textContent = icon;
			div.append(small);
		}
		tooltip.show(div, undefined, mouseX, mouseY);
		showUi();
	}

	class Minimap {
		constructor(parent) {
			this.minimap = createElement("div");
			this.minimap.id = "minimap";
			this.slider = createElement("div");
			this.minimap.append(this.slider);
			parent.append(this.minimap);
			const that = this;
			this.minimap.addEventListener("pointerdown", down => {
				if(!down.isPrimary)
					return;
				const top  = aabb.top;
				const left = aabb.left;
				const abort = new AbortController();
				window.addEventListener("pointermove", move => {
					if(move.pointerId !== down.pointerId)
						return;
					const ratio = aabb.width / that.minimap.clientWidth;
					aabb.top  = top  + ratio*(down.clientY - move.clientY);
					aabb.left = left + ratio*(down.clientX - move.clientX);
					clampAndRefresh();
				}, {signal: abort.signal});
				function stopMove(up) {
					if(up.pointerId !== down.pointerId)
						return;
					abort.abort();
				}
				window.addEventListener("pointerup", stopMove, {signal: abort.signal});
				window.addEventListener("pointercancel", stopMove, {signal: abort.signal});
			});
		}
		resize() {
			if(!options.minimapEnabled)
				return;

			const area = (100**2) * options.minimapSize; // optimalWidth -> scale to maintain area
			const optimalWidth = Math.sqrt((area * aabb.naturalWidth) / aabb.naturalHeight);
			const fitHoriz = containerWidth - 17*2;
			const fitVert = (containerHeight - 17*2) * (aabb.naturalWidth / aabb.naturalHeight);
			const minWidth = Math.min(optimalWidth, fitHoriz, fitVert);
			this.minimap.style.width  = minWidth + "px";
			this.minimap.style.height = minWidth * (aabb.naturalHeight/aabb.naturalWidth) + "px";

			const isTop = options.minimapPosition == "top" || isVideo;
			this.minimap.classList.toggle("top", isTop);
			this.minimap.classList.toggle("bottom", !isTop);
		}
		update() {
			this.minimap.classList.toggle("zoomed-in", !zoomedOut && options.minimapEnabled);
			if(!zoomedOut && options.minimapEnabled) {
				this.slider.style.bottom = Math.max(0, (aabb.height+aabb.top-containerHeight)
					/ aabb.height * 100) + "%";
				this.slider.style.right  = Math.max(0, (aabb.width+aabb.left-containerWidth)
					/ aabb.width * 100) + "%";
				this.slider.style.top  = Math.max(0, -aabb.top / aabb.height * 100) + "%";
				this.slider.style.left = Math.max(0, -aabb.left / aabb.width * 100) + "%";
			}
		}
	}
	let uiHideTimeout;
	function hideUi() {
		clearTimeout(uiHideTimeout);
		document.documentElement.classList.toggle("ui-shown", false);
	}
	function showUi() {
		document.documentElement.classList.toggle("ui-shown", true);
		clearTimeout(uiHideTimeout);
		uiHideTimeout = setTimeout(hideUi, isVideo ? 1300 : 700);
	}
	window.addEventListener("pointermove", showUi);
	document.addEventListener("mouseleave", hideUi);

	// required for makeIcon
	fetch(getURL("/resources/icons.svg")).then(r => r.text().then(svg => document.head.insertAdjacentHTML("beforeend", svg)));

	document.documentElement.style.setProperty("--accent", options.accentColor);
	const minimap = new Minimap(document.documentElement);
	const mainTbContainer = createElement("div");
	document.documentElement.append(mainTbContainer);
	const toolbar = new Toolbar(mainTbContainer, [
		new Button("restorepage", L("a_resetTransform"), viewerActions.resetTransform.action, function() {
			this.button.disabled = !mirrorX && !mirrorY && aabb.rotation === 0;
		}),
		new Button("rotateright", L("a_rotateRight"), viewerActions.rotateRight.action, function() {
			this.button.classList.toggle("on", aabb.rotation !== 0);
		}),
		new Button("flip", L("a_mirrorX"), viewerActions.mirrorX.action, function() {
			this.button.classList.toggle("on", mirrorX);
		}),
		new Button("flipv", L("a_mirrorY"), viewerActions.mirrorY.action, function() {
			this.button.classList.toggle("on", mirrorY);
		}),
		"|",
		new Button("openlink", L("view_raw_svg"), () => {
			const l = window.location;
			// "blob:" urls are reperesented differently in window.location
			const noHash = l.protocol == "blob:" ? l.protocol + l.pathname : l.origin + l.pathname + l.search;
			window.open(noHash + "#disable_viewer", "_blank");
		}, function() {
			this.button.classList.toggle("hidden", !isSVG);
		}),
		new Button("download", L("download"), () => {
			const a = createElement("a");
			const l = window.location;
			// intentionally omit the #fragment because it prevents DL on firefox
			a.href = l.protocol == "blob:" ? l.protocol + l.pathname : l.origin + l.pathname + l.search;
			a.download = "";
			a.click();
		}, function() {
			this.button.classList.toggle("hidden", window.location.protocol === "file:");
		}),
		new Button("settings", L("preferences"), () => {
			if(!DEBUG)
				chrome.runtime.sendMessage(undefined, "open_options", undefined);
		}),
		new Button("fullscreen", L("a_fullscreen"), viewerActions.fullscreen.action),
	]);
	function updateToolbarPostion() {
		const isTop = options.toolbarPosition == "top" || isVideo;
		toolbar.toolbar.classList.toggle("top", isTop);
		toolbar.toolbar.classList.toggle("bottom", !isTop);
		const isVertical = options.toolbarOrientation == "vertical";
		toolbar.toolbar.classList.toggle("vertical", isVertical);
		toolbar.toolbar.classList.toggle("horizontal", !isVertical);
	}
	updateToolbarPostion();
	optionsOnChange.push(updateToolbarPostion);
	toolbar.refresh();
	minimap.resize();
	container.style.setProperty("--pixel-ratio-inv", 1 / window.devicePixelRatio + "px");

	zoom(Math.min(aabb.naturalWidth, getFitWidth()), null, null, true);
	if(document.hidden) {
		document.addEventListener("visibilitychange", () => {
			if(!document.hidden)
				zoom(Math.min(aabb.naturalWidth, getFitWidth()), null, null, true);
		}, {once: true});
	}
	// Sometimes the window height jumps after opening a new tab
	window.addEventListener("resize", () => {
		if(document.timeline.currentTime < 100) // refit image if a resize happens right after loading
			zoom(Math.min(aabb.naturalWidth, getFitWidth()), null, null, true);
	}, {once: true});

	if(image.tagName === "IMG") {
		image.addEventListener("click", e => { // stop browser click handling
			e.stopImmediatePropagation();
			e.preventDefault();
		}, true);
	}

	window.addEventListener("resize", e => {
		e.stopImmediatePropagation();
		e.preventDefault();
		const wasFitBefore = aabb.width === getFitWidth();
		containerWidth  = container.clientWidth;
		containerHeight = container.clientHeight;
		if(wasFitBefore || document.fullscreenElement !== null)
			zoom(getFitWidth(), null, null, true);
		clampAndRefresh(true);
		minimap.resize();
		container.style.setProperty("--pixel-ratio-inv", 1 / window.devicePixelRatio + "px");
	}, true);
	if(isVideo) {
		image.addEventListener("resize", updateNaturalSize); // this doesn't get fired on self-resizing webms
		// workaround for `resize` not triggering. `height: auto;` on the image is required
		(new ResizeObserver(updateNaturalSize)).observe(image);
	}

	container.addEventListener("wheel", e => {
		e.preventDefault();
		let zoom = -e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1/400 : 0.1);
		zoom *= options.scrollSpeed * (options.scrollReverse ? -1 : 1);
		zoomRelative(zoom, 1, e.clientX, e.clientY);
	}, {passive: false});

	{
		let newVel = [];
		let [ptr1, ptr2] = [null, null]; // main, second
		let totalDistanceMoved = 0;
		container.addEventListener("pointerdown", down => {
			velX = 0; velY = 0;
			if(down.isPrimary && down.button === 1) { // middle click pan
				onWheelDown(down);
				return;
			}
			if(down.button !== 0) // left click and touch only
				return;

			if(!ptr1) {
				if(!down.isPrimary)
					return;
				ptr1 = down;
			} else if(!ptr2) {
				ptr2 = down;
				totalDistanceMoved = 100; // prevent cycle zoom after a second finger
			} else {
				return;
			}

			const abort = new AbortController();
			window.addEventListener("pointermove", move => {
				if(move.pointerId !== down.pointerId)
					return;
				const prevMove = move.pointerId === ptr2?.pointerId ? ptr2 : ptr1;
				let dx = move.clientX - prevMove.clientX;
				let dy = move.clientY - prevMove.clientY;
				const prevTS = prevMove.timeStamp;
				if(dx == 0 && dy == 0 || prevTS == 0)
					return;
				//const prevTS = Math.max(ptr1?.timeStamp ?? 0, ptr2?.timeStamp ?? 0);
				if(ptr2) {
					dx /= 2; dy /= 2;
					const prevDist = Math.hypot(ptr1.clientX - ptr2.clientX, ptr1.clientY - ptr2.clientY);
					if(move.pointerId === ptr1.pointerId)
						ptr1 = move;
					else if(move.pointerId === ptr2.pointerId)
						ptr2 = move;
					const newDist = Math.hypot(ptr1.clientX - ptr2.clientX, ptr1.clientY - ptr2.clientY);
					const zoom = (newDist / prevDist) - 1;
					zoomRelative(zoom, 1, (ptr1.clientX + ptr2.clientX)/2, (ptr1.clientY + ptr2.clientY)/2, true);
					showZoomTooltip();
				} else {
					ptr1 = move;
				}
				if(!zoomedOut) {
					aabb.top  += dy
					aabb.left += dx;
					const dt = move.timeStamp - prevTS;
					newVel.push([dx/dt, dy/dt]);
					newVel = newVel.slice(-3);
					clampAndRefresh();
				}

				totalDistanceMoved += Math.hypot(dx, dy);
			}, {signal: abort.signal});
			function stopMove(up) {
				if(up.pointerId !== down.pointerId)
					return;
				abort.abort();

				if(up.type !== "pointercancel" && !ptr2) {
					if(totalDistanceMoved < 10) { // click
						showUi();
						if(isVideo && up.target !== container)
							mediaActions.togglePlayPause.action();
						else if(up.pointerType == "mouse")
							cycleZoom(up.clientX, up.clientY);
						else
							cycleZoom();
					} else if(newVel.length && Math.hypot(...newVel.at(-1)) > 0.3) { // fling
						const newVelSum = newVel.reduce((ac, c) => [ac[0]+c[0], ac[1]+c[1]], [0,0]);
						velX = newVelSum[0] / newVel.length;
						velY = newVelSum[1] / newVel.length;
						newVel = [];
						let prevTS = 0;
						function fling(timestamp) {
							if(prevTS !== 0) {
								if(Math.hypot(velX, velY) < 0.02) {
									velX = 0; velY = 0;
									return;
								}
								const dt = timestamp - prevTS;
								aabb.top  += velY * dt;
								aabb.left += velX * dt;
								clampAndRefresh(true);
								const slowdown = 0.997**dt;
								velX *= slowdown;
								velY *= slowdown;
							}
							prevTS = timestamp;
							requestAnimationFrame(fling);
						}
						requestAnimationFrame(fling);
					}
				}
				if(up.pointerId === ptr1.pointerId) {
					if(ptr2) {
						ptr1 = ptr2;
						ptr2 = null;
					} else {
						ptr1 = null;
						totalDistanceMoved = 0;
					}
				} else ptr2 = null;
			}
			window.addEventListener("pointerup", stopMove, {signal: abort.signal});
			window.addEventListener("pointercancel", stopMove, {signal: abort.signal});
		});
	}
	function onWheelDown(down) {
		let prevTS = 0;
		const mouseOffset = [0, 0];
		function onFrame(timestamp) {
			if(prevTS === null)
				return;
			if(prevTS !== 0) {
				const dt = timestamp - prevTS;
				if(options.middleClickAction === "pan") {
					aabb.left -= mouseOffset[0] * dt * 0.02;
					aabb.top  -= mouseOffset[1] * dt * 0.02;
					clampAndRefresh();
				} else if(options.middleClickAction === "zoom") {
					zoomRelative((mouseOffset[1] / containerHeight) * dt * -0.05, 2, down.clientX, down.clientY);
				}
			}
			prevTS = timestamp;
			requestAnimationFrame(onFrame);
		}
		requestAnimationFrame(onFrame);
		const abort = new AbortController();
		window.addEventListener("pointermove", move => {
			if(move.pointerId !== down.pointerId)
				return;
			mouseOffset[0] = move.clientX - down.clientX;
			mouseOffset[1] = move.clientY - down.clientY;
		}, {signal: abort.signal});
		function stopMove(up) {
			if(up.pointerId !== down.pointerId)
				return;
			prevTS = null;
			abort.abort();
		}
		window.addEventListener("pointerup", stopMove, {signal: abort.signal});
		window.addEventListener("pointercancel", stopMove, {signal: abort.signal});
	}

	function getFitWidth() {
		if(aabb.naturalWidth / aabb.naturalHeight > containerWidth / containerHeight)
			return containerWidth;
		return containerHeight * (aabb.naturalWidth / aabb.naturalHeight);
	}

	function cycleZoom(mouseX = null, mouseY = null) {
		const [smaller, larger] = [aabb.naturalWidth, getFitWidth()].sort((a, b) => a - b);
		zoom(aabb.width === smaller ? larger : smaller, mouseX, mouseY);
	}

	function zoom(width, mouseX = null, mouseY = null, noTooltip = false) {
		const oldW = aabb.width;
		aabb.width = width;
		zoomReposition(oldW, mouseX, mouseY);
		clampAndRefresh();

		if(!noTooltip)
			showZoomTooltip(mouseX, mouseY);
	}

	// TODO: allow custom snaps via string like "100%'' F'FIT' 100R%'1:1' 200%[.5] 300%[.5] 400%[.5]"
	// add optional snaps when shift is held
	// ignore snaps when ctrl/alt is held
	const snapDefs = [
		{ label: "", get w() { return aabb.naturalWidth; } },
		{ label: "FIT", get w() { return getFitWidth(); } },
		// test scaling in firefox abot:config layout.css.devPixelsPerPx, or just zoom page
		{ label: "1:1", get w() { return window.devicePixelRatio !== 1 ? aabb.naturalWidth/window.devicePixelRatio : null; } },
		{ get w() { return aabb.naturalWidth*2; }, margin: 0.5 },
		{ get w() { return aabb.naturalWidth*3; }, margin: 0.5 },
		{ get w() { return aabb.naturalWidth*4; }, margin: 0.5 },
	];
	let accumFactor = 0, accumFactorTime = 0;
	function zoomRelative(factor, margin = 1, mouseX = null, mouseY = null, noTooltip = false) {
		const oldW = aabb.width;
		// accumFactor will add up scroll factors when in a snapped state
		// this allows multiple small scrolls (like from a touchpad) to overcome the snap
		const now = Date.now();
		if(accumFactorTime + 500 < now)
			accumFactor = 0;
		accumFactor += factor;

		let newW = accumFactor > 0 ? oldW * (1+accumFactor) : oldW / (1-accumFactor);

		const marginLeave = 0.1 * margin;
		const marginEnter = 0.05 * margin; // set to 0 for resistance-only snapping

		function getSnap(max = false, filter) {
			return snapDefs.reduce((ac, e) => filter(e.w) && (max ? e.w > ac.w : e.w < ac.w) ? e : ac,
				{w: max ? -Infinity : Infinity, margin: 0});
		}
		if(accumFactor > 0) {
			const current = getSnap(true, w => w <= oldW);
			const next = getSnap(false, w => w > oldW);
			if(newW > next.w - oldW * marginEnter*(next.margin??1))
				if(newW < (next.w + current.w) / 2) // if closer to the current snap, don't change
					newW = oldW;
				else
					newW = next.w;
			else if(newW < current.w + oldW * marginLeave*(current.margin??1))
				newW = oldW;
		} else {
			const current = getSnap(false, w => w >= oldW);
			const next = getSnap(true, w => w < oldW);
			if(newW < next.w + oldW * marginEnter*(next.margin??1))
				if(newW > (next.w + current.w) / 2)
					newW = oldW;
				else
					newW = next.w;
			else if(newW > current.w - oldW * marginLeave*(current.margin??1))
				newW = oldW;
		}

		accumFactorTime = now;
		if(newW !== oldW) {
			newW = Math.max(newW, 1);
			// too much zoom causes a rendering glitch
			const maxZoom = isSVG ? 400 : 40;
			newW = Math.min(newW, Math.max(aabb.naturalWidth * maxZoom, containerWidth));
			accumFactor = 0;
			zoom(newW, mouseX, mouseY, true);
		}
		//else showTooltip("accumFactor: " + accumFactor.toFixed(2), 1000, mouseX, mouseY);
		if(!noTooltip)
			showZoomTooltip(mouseX, mouseY);
	}

	function zoomReposition(oldW, mouseX = null, mouseY = null) {
		const oldH = oldW * (aabb.naturalHeight / aabb.naturalWidth);

		const mouseimgX = (typeof mouseX != "number" ? containerWidth/2  : mouseX) - aabb.left;
		const mouseimgY = (typeof mouseY != "number" ? containerHeight/2 : mouseY) - aabb.top;
		aabb.top  -= (aabb.height - oldH)/(oldH/mouseimgY);
		aabb.left -= (aabb.width - oldW)/(oldW/mouseimgX);
	}

	function updateTransform(didRotate = false) {
		if(didRotate) {
			minimap.resize();
			clampAndRefresh();
		}
		container.style.setProperty("--image-transform",
			"rotate(" + (aabb.rotation*90) + "deg) " + (mirrorX ? "scaleX(-1) " : "") + (mirrorY ? "scaleY(-1)" : ""));
	}

	function clampAndRefresh(dontStopFling = false) {
		if(!dontStopFling) {
			velX = 0;
			velY = 0;
		}

		const margin = options.margin;

		// center if zoomed out
		if(aabb.width <= containerWidth)
			aabb.left = (containerWidth - aabb.width)/2;
		else {
			const x = aabb.left;
			if(x > margin)
				aabb.left = margin;
			if(x < containerWidth - aabb.width - margin)
				aabb.left = containerWidth - aabb.width - margin;
		}

		if(Math.floor(aabb.height) <= containerHeight)
			aabb.top = (containerHeight - aabb.height)/2;
		else {
			const y = aabb.top;
			if(y > margin)
				aabb.top = margin;
			if(y < containerHeight - aabb.height - margin)
				aabb.top = containerHeight - aabb.height - margin;
		}

		zoomedOut = aabb.width <= containerWidth && Math.floor(aabb.height) <= containerHeight;
		container.classList.toggle("pixelated", aabb.width/aabb.naturalWidth >= options.pixelatedScale
			&& (isVideo ? !zoomedOut : true));
		if(!isSVG && !isVideo)
			image.draggable = zoomedOut;
		container.style.cursor = !zoomedOut ? "move"
			: (aabb.width > aabb.naturalWidth ? "zoom-out" : "zoom-in");

		minimap.update();

		// update UI overlap
		if(options.minimapEnabled)
			minimap.minimap.classList.toggle("overlapping",
				(options.minimapPosition == "top"
					? aabb.top < minimap.minimap.clientHeight - 20
					: aabb.top + aabb.height > containerHeight - minimap.minimap.clientHeight - 20)
				&& aabb.left + aabb.width > containerWidth - minimap.minimap.clientWidth - 20);
		if(!toolbar.embedded)
			toolbar.tbContainer.classList.toggle("overlapping",
				(options.toolbarPosition == "top"
					? aabb.top < toolbar.tbContainer.clientHeight - 18
					: aabb.top + aabb.height > containerHeight - toolbar.tbContainer.clientHeight + 18)
				&& aabb.left < toolbar.tbContainer.clientWidth - 18);
		if(isVideo)
			videoControls.controls.classList.toggle("overlapping",
				aabb.top + aabb.height > containerHeight - videoControls.controls.clientHeight);
		
		if(!isSVG && !isVideo && (!image.naturalWidth || !image.naturalHeight)) // sanity check for Firefox
			addErrorMessage("Image loading was interrupted");
	}

	// framerate detection (hacky)
	if(isVideo && image.requestVideoFrameCallback) {
		let prevTime = 0;
		const occ = {};
		let numSamples = 0;
		function onFrame(_t, meta) {
			if(meta) {
				const rate = Math.round(1/(meta.mediaTime - prevTime));
				//console.log(rate);
				if(rate > 1 && rate < 300) {
					occ[rate] = (occ[rate] || 0) + 1;
					numSamples++;
				}
				prevTime = meta.mediaTime;
			}
			if(numSamples < 40)
				image.requestVideoFrameCallback(onFrame);
			else {
				console.log("framerate sampling complete:", occ);
				image._detectedFramerate = parseInt(Object.keys(occ).reduce((a, b) => (occ[a] > occ[b]) ? a : b));
				console.log("framerate:", image._detectedFramerate);
			}
		}
		onFrame();
	}
}

/** @param {HTMLVideoElement} audio */
function audioViewer(audio) {
	// TODO: ensure that urls like http://bla/vid.mp4#t=15,20 work (they seem to)
	document.title = getFilename();
	document.body.classList.add("audio");

	const tooltip = new Tooltip(document.documentElement);
	const mediaActions = makeMediaActions(audio, true, tooltip);

	document.addEventListener("keydown", down => {
		if(down.altKey || down.ctrlKey || down.metaKey)
			return;
		down.preventDefault(); // override the browser's keybinds, prevent double events
		// if preventDefault isn't called, media_document.cc redirects the event to the MediaElement
		// default keybinds for MediaControls: https://source.chromium.org/chromium/chromium/src/+/main:third_party/blink/renderer/modules/media_controls/media_controls_impl.cc#:~:text=DynamicTo%3CKeyboardEvent%3E(event)%3B

		const action = mediaActions[getKeybinds("mediaKeybinds")[down.code]];
		if(!action)
			return;

		if(down.repeat && !action.repeat)
			return;
		action.action(down);
	});
}
function formatTime(secs, millis = false) {
	if(secs === Infinity)
		return "INF";
	const s = Math.floor(secs % 60);
	const m = Math.floor(secs / 60 % 60);
	const h = Math.floor(secs / 60 / 60);
	return (h ? `${h}:${(""+m).padStart(2, "0")}:${(""+s).padStart(2, "0")}`
		: `${m}:${(""+s).padStart(2, "0")}`) + (millis ? "."+Math.floor((secs%1)*1000) : "");
}

/**
 * Creates an element in the HTML namespace
 * use this wrapper because document.createElement defaults to null namespace in SVG pages
 * @param {string} name - Tag name
 * @returns {HTMLElement}
 */
function createElement(name, options) {
	return document.createElementNS("http://www.w3.org/1999/xhtml", name, options);
}

function addErrorMessage(text, canRepeat = false) {
	console.error("[viewer error] " + text);
	let errors = document.getElementById("errors");
	if(!errors) {
		errors = createElement("div");
		errors.id = "errors";
		document.documentElement.append(errors);
	}
	if(!canRepeat)
		for(const e of errors.children)
			if(e.textContent == text)
				return;
	const div = createElement("div");
	div.textContent = text;
	errors.append(div);
}

function getFilename() {
	let filename = window.location.pathname;
	try {
		const rawFN = filename.match(/(?!\/)([^\/]+)(?:\/*)$/)?.[1];
		if(rawFN)
			filename = decodeURIComponent(rawFN);
	} catch {}
	return filename;
}

function setBasicStyle() {
	console.log("common style");

	const styleEl = createElement("style");
	document.head.append(styleEl);
	const sheet = styleEl.sheet; let i = 0;
	//sheet.insertRule(`@import "${getURL("/resources/viewerStyle.css")}";`, i++);
	sheet.insertRule(`:root {
		background: #242424 !important;
		color-scheme: dark;
	}`, i++);
	sheet.insertRule(`body {
		background: transparent !important;
	}`, i++);

	// prevent zoom on mobile
	document.querySelector("meta[name=viewport]")?.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no");

	// disable Dark Reader for page
	const lock = createElement("meta");
	lock.name = "darkreader-lock";
	document.head.append(lock);

	// firefox native stylesheets can be disabled if needed
	//document.styleSheets[N].disabled = true;
}
function loadFullStyle(cb, retryAttempts = 10) {
	const link = createElement("link");
	link.rel = "stylesheet";
	link.href = getURL("/resources/viewerStyle.css");
	document.head.append(link);
	link.addEventListener("load", cb, {once: true});
	// when opening a video on chrome, viewerStyle.css request fails if not delayed
	link.addEventListener("error", () => {
		console.log("Error loading full css, " + (retryAttempts > 0 ? "retrying..." : "no more retries"));
		link.remove();
		if(retryAttempts > 0)
			requestAnimationFrame(() => loadFullStyle(cb, retryAttempts - 1));
	}, {once: true});
}

function getSVGSize(svg) {
	// third_party/blink/renderer/core/layout/svg/layout_svg_root.cc  -> LayoutSVGRoot::UnscaledNaturalSizingInfo
	function lengthToPixels(l) {
		if(l.unitType === SVGLength.SVG_LENGTHTYPE_PERCENTAGE || !l.valueInSpecifiedUnits)
			return null;
		try {
			return l.value; // not sure if CSS pixels or viewBox pixels
		} catch {
			return l.valueInSpecifiedUnits * 16; // for relative units like ems
		}
	}
	let w = lengthToPixels(svg.width.baseVal);
	let h = lengthToPixels(svg.height.baseVal);

	let ratio = null;
	const vb = svg.viewBox.baseVal;
	if(vb.width && vb.height)
		ratio = vb.width / vb.height;

	if(w && !h) {
		h = w / (ratio ?? 1);
	} else if(h && !w) {
		w = h * (ratio ?? 1);
	} else if(!w && !h) {
		w = 1000; // TODO: use getBBox or getBoundingClientRect as a last resort
		h = w / (ratio ?? 1);
	}
	return [w, h];
}
function transformSVGPage() {
	// SVG zooming performance sucks. I've considered using an <img> with a Blob source like:
	//on DOMContentLoaded => image.src = URL.createObjectURL(new Blob([svg.outerHTML], {type: "image/svg+xml"}))
	// <img> isn't any faster on chromium. Maybe only rendering to a canvas will help
	let svg = document.documentElement;
	if(!svg)
		throw new Error("viewer: no document");

	// parsererror example: https://upload.wikimedia.org/wikipedia/commons/f/ff/Bandeira_do_EMCFA_atual.svg
	if(svg.localName === "html") // the browser has turned the page into html to add <parsererror> messages
		svg = document.querySelector("svg");

	if(!svg || svg.localName !== "svg") // localName returns "svg" incase <svg:svg> syntax is used
		throw new Error("viewer: no <svg> found");

	// prevent flicker
	svg.style.display = "none";

	const html = createElement("html");
	html.dataset.mediaVLoaded = "true";
	const body = createElement("body");
	html.append(createElement("head"), body);
	const svgDiv = createElement("div");
	svgDiv.id = "svg";
	body.append(svgDiv);
	const shadow = svgDiv.attachShadow({mode: "open"}); // prevents styles inside the svg from affecting the viewer ui
	svg.part = "svg"; // make it stylable from outside
	document.documentElement.replaceWith(html);
	shadow.append(svg);
	const [w, h] = getSVGSize(svg);

	const vb = svg.viewBox.baseVal;
	if(!vb.width)
		vb.width = w;
	if(!vb.height)
		vb.height = h;

	svgDiv.style.aspectRatio = `${w} / ${h}`;
	svgDiv.naturalWidth = w;
	svgDiv.naturalHeight = h;
	return svgDiv;
}

if((document.documentElement.dataset.mediaVLoaded !== "true" && window.location.hash !== "#disable_viewer") || DEBUG) {
	document.documentElement.dataset.mediaVLoaded = "true";
	const imageMimes = [
		"image/jpeg",
		"image/pjpeg",
		"image/jpg",
		"image/webp",
		"image/png",
		"image/apng",
		"image/gif",
		"image/bmp",
		"image/vnd.microsoft.icon", // ico
		"image/x-icon",             // ico
		"image/x-xbitmap",          // xbm
		"image/x-png",
		"image/avif",
		"image/jxl",                 // jpeg-xl (if supported)
		"multipart/x-mixed-replace", // mjpeg
		"image/svg+xml"              // svg
		// How chromium gets naturalW/H from an svg:
		// https://chromium.googlesource.com/chromium/src/+/HEAD/third_party/blink/renderer/core/svg/graphics/svg_image.cc
	];
	const mime = DEBUG ? "image/png" : document.contentType;
	const isVideo = mime.startsWith("video/") || mime.startsWith("audio/") || mime == "application/ogg"
		|| mime == "application/vnd.apple.mpegurl" || mime == "application/x-mpegurl"; // HLS is now supported in chromium
	if(isVideo || imageMimes.includes(mime)) {
		console.log("document.contentType:", mime);
		if(window.location.hash === "#popup") {
			window.addEventListener("keydown", down => {
				if(down.code === "Escape" && !document.fullscreenElement)
					window.close();
			});
		}
		loadOptions();
		if(!DEBUG)
			chrome.storage.sync.onChanged.addListener(loadOptions);
		if(mime === "image/svg+xml") {
			const image = transformSVGPage();
			setBasicStyle();
			//loadFullStyle(() => {});
			loadFullStyle(() => imageViewer(image));
		} else {
			const media = document.querySelector("body > " + (isVideo ? "video" : "img"));
			if(media) {
				foundMedia(media);
			} else {
				console.log("media element not found right away. using MutationObserver");
				(new MutationObserver((_muts, obs) => {
					const media = document.querySelector("body > " + (isVideo ? "video" : "img"));
					if(media) {
						obs.disconnect();
						foundMedia(media);
					}
				})).observe(document, {childList: true, subtree: true});
			}
			function foundMedia(media) {
				console.log("found media element:", media, "; loading viewer");
				if(isVideo) {
					const video = media;
					setBasicStyle();
					loadFullStyle(() => {
						if(!video.readyState) {
							console.log("waiting for metadata");
							video.addEventListener("loadedmetadata", () => {
								console.assert(video.readyState > 0);
								if(video.videoWidth || video.videoHeight)
									imageViewer(video);
								else
									audioViewer(video);
							}, {once: true});
						} else {
							if(video.videoWidth || video.videoHeight)
								imageViewer(video);
							else
								audioViewer(video);
						}
					});
				} else {
					const image = media;
					function waitUntilReady() {
						if(!image.naturalWidth || !image.naturalHeight) {
							if(image.complete && image.currentSrc) {
								addErrorMessage("Image is corrupted");
							} else {
								console.log("don't have naturalW,H, waiting 1 frame...");
								requestAnimationFrame(waitUntilReady);
							}
						} else if(!document.body.clientWidth || !document.body.clientHeight) {
							// Firefox oddity. only clientHeight seems affected
							console.log("don't have body.clientW/H, waiting 1 frame...");
							requestAnimationFrame(waitUntilReady);
						} else {
							console.log("starting viewer");
							console.log("final image.naturalW,H:", image.naturalWidth, image.naturalHeight);
							console.log("final body.clientW,H", document.body.clientWidth, document.body.clientHeight);
							imageViewer(image);
						}
					}
					console.log("body.clientW,H:", document.body.clientWidth, document.body.clientHeight);
					console.log("image.naturalW,H:", image.naturalWidth, image.naturalHeight);
					image.onload = e => console.log("onload", e);
					image.onerror = e => console.log("onerror", e);
					//image.decode().then(() => console.log("decoded")).catch(e => console.error("decoding error", e));
					// decode() is the same as onload and onerror, but it can give false positives: Node bound to inactive document
					// normally onload gets called when the image is fully loaded
					// with mjpeg, onload gets called when we get the metadata, which is convenient
					// onload doesn't seem get called on corrupted images

					setBasicStyle();
					loadFullStyle(waitUntilReady);
				}
			}
		}
	}
} else
	console.log("viewer already loaded");

// DOMContentLoaded waits for the whole image/video/audio to load
//document.addEventListener("DOMContentLoaded", () => console.log("DOMContentLoaded"));
