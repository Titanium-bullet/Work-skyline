// A toolbar popup is capped at 800×600 px, which cramps the 3D city, so the
// icon opens the skyline in a full browser tab instead.
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("index.html") });
});
