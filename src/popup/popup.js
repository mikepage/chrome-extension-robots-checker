const urlInput = document.getElementById('urlInput');
const checkBtn = document.getElementById('checkBtn');
const chainContainer = document.getElementById('chain');
const emptyMsg = document.getElementById('empty');
const hopTemplate = document.getElementById('hop-template');

let activeTabId = null;

// Load current tab domain and auto-check on open
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  if (tab?.url && /^https?:\/\//.test(tab.url)) {
    const domain = new URL(tab.url).hostname;
    urlInput.value = domain;
    activeTabId = tab.id;

    // Auto-navigate to bare http domain to catch full redirect chain
    checkBtn.disabled = true;
    chainContainer.innerHTML = '<div class="loading">Following redirects...</div>';
    chrome.runtime.sendMessage({ action: 'startCheck', tabId: tab.id, url: 'http://' + domain });
  }
});

// Listen for results from service worker
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'redirectResults') {
    renderChain(message.chain);
  }
});

checkBtn.addEventListener('click', () => {
  const input = urlInput.value.trim();
  if (input) startCheck(input);
});

urlInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const input = urlInput.value.trim();
    if (input) startCheck(input);
  }
});

async function startCheck(input) {
  let domain;
  try {
    if (/^https?:\/\//i.test(input)) {
      domain = new URL(input).hostname;
    } else {
      domain = new URL('http://' + input).hostname;
    }
  } catch { return; }

  const url = 'http://' + domain;
  urlInput.value = domain;

  // Request permissions for all protocol/www variants of this domain
  const origins = [`http://${domain}/*`, `https://${domain}/*`];
  if (!domain.startsWith('www.')) {
    origins.push(`http://www.${domain}/*`, `https://www.${domain}/*`);
  } else {
    const bare = domain.replace(/^www\./, '');
    origins.push(`http://${bare}/*`, `https://${bare}/*`);
  }

  const granted = await chrome.permissions.request({ origins });
  if (!granted) {
    chainContainer.innerHTML = '<div class="hop"><div class="hop-header"><span class="hop-status error">denied</span></div><div class="hop-url">Permission denied - click Check Redirects again to allow.</div></div>';
    return;
  }

  if (!activeTabId) {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTabId = tab.id;
  }

  checkBtn.disabled = true;
  chainContainer.innerHTML = '';
  emptyMsg.classList.add('hidden');

  const loading = document.createElement('div');
  loading.className = 'loading';
  loading.textContent = 'Following redirects...';
  chainContainer.appendChild(loading);

  // Tell service worker to navigate the tab and capture redirects
  chrome.runtime.sendMessage({ action: 'startCheck', tabId: activeTabId, url });
}

function renderChain(chain) {
  chainContainer.innerHTML = '';
  checkBtn.disabled = false;

  if (!chain || chain.length === 0) {
    emptyMsg.classList.remove('hidden');
    return;
  }

  if (chain.length === 1 && chain[0].status >= 200 && chain[0].status < 300) {
    emptyMsg.classList.remove('hidden');
    return;
  }

  chain.forEach((hop, i) => {
    if (i > 0) {
      const arrow = document.createElement('div');
      arrow.className = 'arrow';
      arrow.textContent = '\u2193';
      chainContainer.appendChild(arrow);
    }

    const el = hopTemplate.content.firstElementChild.cloneNode(true);
    const statusEl = el.querySelector('.hop-status');
    const typeEl = el.querySelector('.hop-type');
    const urlEl = el.querySelector('.hop-url');

    const status = hop.status;
    statusEl.textContent = typeof status === 'number' ? status : status;

    if (typeof status === 'number' && status >= 300 && status < 400) {
      statusEl.classList.add('redirect');
    } else if (typeof status === 'number' && status >= 200 && status < 300) {
      statusEl.classList.add('ok');
    } else {
      statusEl.classList.add('error');
    }

    typeEl.textContent = hop.type || '';
    urlEl.textContent = hop.url;

    chainContainer.appendChild(el);
  });
}
