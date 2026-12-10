function L(name, subst) {
	const m = chrome.i18n.getMessage(name, subst);
	return m === "" ? name : m;
}
const manifest = chrome.runtime.getManifest();

document.title = L("preferences");
document.querySelectorAll(".loc").forEach(el => el.textContent = L(el.textContent));

document.getElementById("version").textContent = "v" + manifest.version;
document.getElementById("title").textContent = manifest.name;

//document.getElementById("link_homepage").href = manifest.homepage_url;
document.getElementById("link_homepage").href = "https://github.com/teodor6140/betterimageviewer";
document.getElementById("link_chromestore").href = "https://chromewebstore.google.com/detail/" + chrome.runtime.id;

const defaults = {
	scrollSpeed: 1,
	scrollReverse: false,
	pixelatedScale: 4,
	middleClickAction: "pan",
	margin: 30,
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
let options = JSON.parse(JSON.stringify(defaults));

const formatPercent = v => (v * 100).toFixed(0) + "%";
const optionsLayout = {
	"scrollSpeed": {type: "range", min: 0.2, max: 3, step: 0.05, format: formatPercent},
	"scrollReverse": {type: "checkbox"},
	"pixelatedScale": {type: "range", min: 1, max: 8, step: 1, format: formatPercent},
	"middleClickAction": {type: "select", values: ["pan", "zoom", "disabled"]},
	"margin": {type: "range", min: 0, max: 80, step: 5, format: v => v + "px"},
	"minimapEnabled": {type: "checkbox"},
	"minimapSize": {type: "range", min: 0.2, max: 3, step: 0.1, format: formatPercent, cond: () => options.minimapEnabled},
	"minimapPosition": {type: "select", values: ["top", "bottom"], cond: () => options.minimapEnabled},
	"toolbarPosition": {type: "select", values: ["top", "bottom"]},
	"toolbarOrientation": {type: "select", values: ["horizontal", "vertical"]},
	"accentColor": {type: "color"}
};

function saveOption(name, value) {
	if(typeof name !== "string")
		throw new TypeError("name should be a string");
	console.log(`saving change to ${name}:`, value);
	saveStatus.textContent = "";
	chrome.storage.sync.set({[name]: value})
		.then(() => saveStatus.innerHTML = `<span style="color: silver;">${L("status_saved")}</span>`)
		.catch(e => {
			console.error(e);
			saveStatus.innerHTML = `<b style="color: red;">${L("status_fail_see_console")}</b>`
		});
}
function commitInput(name) {
	const input = optionsLayout[name];
	if(input.type == "checkbox")
		options[name] = input.inputElement.checked;
	else if(input.type == "range")
		options[name] = input.inputElement.valueAsNumber;
	else
		options[name] = input.inputElement.value;
}
function updateInput(name, skipValue = false) {
	const input = optionsLayout[name];
	if(!skipValue) {
		if(input.type == "checkbox")
			input.inputElement.checked = options[name];
		else if(input.type == "range")
			input.inputElement.valueAsNumber = options[name];
		else
			input.inputElement.value = options[name];
	}

	if(name == "accentColor")
		document.body.style.setProperty("--accent", input.inputElement.value);
	else if(input.type == "range")
		input.textElement.innerHTML = input.format(input.inputElement.valueAsNumber);

	input.inputElement.disabled = input.cond && !input.cond();
	input.resetBtn.style.visibility = options[name] === defaults[name] ? "hidden" : "visible";
}
const saveStatus = document.getElementById("save_status");
const optionsTable = document.getElementById("options_table");
for(const o in optionsLayout) {
	const input = optionsLayout[o];
	const tr = document.createElement("tr");
	const tdLabel = document.createElement("td");
	const label = document.createElement("label");
	label.htmlFor = o;
	label.textContent = L("o_" + o);
	tdLabel.append(label);
	tr.append(tdLabel);

	const tdInput = document.createElement("td");
	if(input.type == "range") {
		input.inputElement = document.createElement("input");
		input.inputElement.type = "range";
		input.inputElement.min = input.min;
		input.inputElement.max = input.max;
		input.inputElement.step = input.step;
		input.textElement = document.createElement("output");
		input.textElement.htmlFor = o;
		tdInput.append(input.inputElement, input.textElement);
	} else if(input.type == "select") {
		input.inputElement = document.createElement("select");
		for(const v of input.values) {
			const opt = document.createElement("option");
			opt.value = v;
			opt.textContent = L("val_" + v);
			if(v === defaults[o])
				opt.setAttribute("selected", "true");
			input.inputElement.append(opt);
		}
		tdInput.append(input.inputElement);
	} else if(input.type == "color") {
		input.inputElement = document.createElement("input");
		input.inputElement.type = "color";
		tdInput.append(input.inputElement);
	} else if(input.type == "checkbox") {
		input.inputElement = document.createElement("input");
		input.inputElement.type = "checkbox";
		tdInput.append(input.inputElement);
	}
	input.inputElement.id = o;
	input.inputElement.oninput = () => updateInput(o, true);
	input.inputElement.onchange = () => {
		commitInput(o);
		saveOption(o, options[o]);
	};
	input.resetBtn = document.createElement("button");
	input.resetBtn.classList.add("key", "reset");
	input.resetBtn.textContent = "↶";
	input.resetBtn.title = L("reset_option");
	input.resetBtn.onclick = () => {
		options[o] = defaults[o];
		updateInput(o);
		saveOption(o, options[o]);
	};
	input.resetBtn.style.visibility = "hidden";
	tdInput.append(input.resetBtn);
	tr.append(tdInput);

	optionsTable.append(tr);
}

document.getElementById("reset").onclick = () => {
	saveStatus.textContent = "";
	chrome.storage.sync.set(defaults).then(loadSettings).catch(e => {
		console.error(e);
		saveStatus.innerHTML = `<b style="color: red;">${L("status_fail_see_console")}</b>`
	});
};

const keyDialog = document.getElementById("key_dialog");
let kdSection, kdAction, kdKey;
keyDialog.addEventListener("close", () => {
	kdSection = null; kdAction = null; kdKey = null;
});
keyDialog.addEventListener("keydown", k => {
	if(!kdSection || !kdAction)
		return;
	if(k.code.match(/^(Control|Shift|Alt|Meta)(Left|Right)?$/))
		return;
	k.preventDefault();
	const prevIndex = options[kdSection][kdAction].indexOf(kdKey);
	if(prevIndex !== -1)
		options[kdSection][kdAction][prevIndex] = k.code;
	else if(!options[kdSection][kdAction].includes(k.code))
		options[kdSection][kdAction].push(k.code);
	saveOption(kdSection, options[kdSection]);
	renderKeyCells(kdSection);
	keyDialog.close();
});
document.getElementById("key_delete").onclick = () => {
	options[kdSection][kdAction] = options[kdSection][kdAction].filter(k => k !== kdKey);
	saveOption(kdSection, options[kdSection]);
	renderKeyCells(kdSection);
	keyDialog.close();
};
function openDialog(section, action, key) {
	kdSection = section; kdAction = action; kdKey = key;
	keyDialog.querySelector("#key_curaction").textContent = L("a_" + action);
	keyDialog.classList.toggle("addnew", !key);
	if(key)
		keyDialog.querySelector("#key_curkey").textContent = formatKey(key);
	keyDialog.showModal();
}

const kbTable = {"viewerKeybinds": {}, "mediaKeybinds": {}};

const shortcutsContainer = document.getElementById("shortcuts_container");
function formatKey(str) {
	const rep = {
		"ArrowUp":    "↑",
		"ArrowDown":  "↓",
		"ArrowLeft":  "←",
		"ArrowRight": "→",
		"BracketLeft":  "[",
		"BracketRight": "]",
		"Comma":  ",",
		"Period": ".",
		"Slash":  "/",
		"Minus":  "-",
		"Equal":  "=",
		"Quote":  "'",
		"Backslash": "\\",
		"Backquote": "`",
	};
	if(rep[str])
		return rep[str];
	const short = str.match(/(?:Key|Digit)(.+)/);
	if(short)
		return short[1];
	return str.replaceAll(/(?!^)([A-Z])/g, " $1");
}
function renderKeyCells(section) {
	// count conflicts for each key
	const occ = Object.values(options[section]).flat()
		.reduce((acc, v) => { acc[v] = (acc[v] || 0) + 1; return acc; }, {});

	for(const action in kbTable[section]) {
		kbTable[section][action].replaceChildren();
		const keys = options[section][action];
		for(const k of keys) {
			const button = document.createElement("button");
			button.classList.add("key");
			button.classList.toggle("conflict", occ[k] > 1);
			button.textContent = formatKey(k);
			button.onclick = () => openDialog(section, action, k);
			kbTable[section][action].append(button);
		}
		const addBtn = document.createElement("button");
		addBtn.classList.add("key", "add");
		addBtn.textContent = "+";
		addBtn.onclick = () => openDialog(section, action, null);
		kbTable[section][action].append(addBtn);

		const defKeys = defaults[section][action];
		if(keys.length !== defKeys.length || !keys.every((v, i) => v === defKeys[i])) {
			const resetBtn = document.createElement("button");
			resetBtn.classList.add("key", "reset");
			resetBtn.textContent = "↶";
			resetBtn.title = L("reset_option");
			resetBtn.onclick = () => {
				options[section][action] = JSON.parse(JSON.stringify(defKeys));
				saveOption(section, options[section]);
				renderKeyCells(section);
			};
			kbTable[section][action].append(resetBtn);
		}
	}
}
for(const section in kbTable) {
	const details = document.createElement("details");
	const summary = document.createElement("summary");
	summary.textContent = L("kbsect_" + section);
	const table = document.createElement("table");
	for(const action in defaults[section]) {
		if(action.match(/^zoom[2-4]$/))
			continue;
		const tr = document.createElement("tr");
		const tdLabel = document.createElement("td");
		tr.append(tdLabel);
		if(action == "zoom1") {
			tdLabel.textContent = L("a__zoom1234");
			tdLabel.colSpan = 2;
		} else {
			tdLabel.textContent = L("a_" + action);
			const tdKeys = document.createElement("td");
			kbTable[section][action] = tdKeys;
			tr.append(tdKeys);
		}
		table.append(tr);
	}
	details.append(summary, table);
	shortcutsContainer.append(details);
}

function loadSettings() {
	chrome.storage.sync.get(defaults, newOptions => {
		options = newOptions;
		for(const o in optionsLayout)
			updateInput(o);
		renderKeyCells("viewerKeybinds");
		renderKeyCells("mediaKeybinds");
	});
}
loadSettings();
chrome.storage.sync.onChanged.addListener(loadSettings);
