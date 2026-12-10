const VERBOSE = false;

chrome.runtime.onMessage.addListener((message, sender, _sendResponse) => {
	if(VERBOSE) console.log("message:", message, sender);
	if(message === "open_options") {
		chrome.runtime.openOptionsPage();
	}
});

async function openPopup(url) {
	if(VERBOSE) console.log("opening popup:", url);
	const parent = await chrome.windows.getCurrent();
	const width =  Math.round(parent.width * 0.7);
	const height = Math.round(parent.height * 0.7);
	chrome.windows.create({url: url.replace(/$|#.*/, "#popup"), type: "popup", focused: true, width, height,
		top:  Math.round(parent.top + (parent.height - height)/2),
		left: Math.round(parent.left + (parent.width - width)/2)
	});
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
	if(VERBOSE) console.log("context menu clicked:", info, tab);
	if(info.mediaType && ["video", "audio", "image"].includes(info.mediaType))
		openPopup(info.srcUrl);
});
chrome.contextMenus.removeAll(() => {
	chrome.contextMenus.create({
		id: "openmediapopup",
		title: chrome.i18n.getMessage("open_in_popup"),
		contexts: ["video", "audio", "image"],
		targetUrlPatterns: ["*://*/*", "file:///*"]
	});
});
