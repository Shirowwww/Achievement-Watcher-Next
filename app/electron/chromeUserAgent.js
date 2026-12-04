'use strict';

const UA_PLATFORM = { win32: 'Windows NT 10.0; Win64; x64', darwin: 'Macintosh; Intel Mac OS X 10_15_7' };

// Sign-in edges (EA, Sony) refuse or challenge Electron's own user agent: present the Chrome it is built on.
const chromeUserAgent = () =>
  `Mozilla/5.0 (${UA_PLATFORM[process.platform] || 'X11; Linux x86_64'}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;

module.exports = { chromeUserAgent };
