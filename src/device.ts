// Only loopback may call the PC server. All hosted inference runs in the browser.
export const androidPhone = /Android/i.test(navigator.userAgent)
export const pcModel = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
export const iphoneLink = pcModel ? 'https://limitbreak-ascent.pages.dev' : location.origin
