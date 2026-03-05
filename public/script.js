// ============================================
// PROMAN - Postman Clone
// Código mejorado con búsqueda y estilo Postman
// ============================================

// ============================================
// 1. ESTADO GLOBAL
// ============================================
const AppState = {
  selectedCollection: null,
  activeMenu: null,
  isModalOpen: false,
  collections: [],
  searchQuery: '',
  currentEndpoint: null,  // Track current endpoint info
  environments: [],
  selectedEnvironment: null
};

// Función global para escapar HTML
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ============================================
// 2. SERVICIO API
// ============================================
const ApiService = {
  // Colecciones
  async getCollections() {
    const res = await fetch('/api/collections');
    let data = await res.json();
    if (!Array.isArray(data) && typeof data === 'object') {
      data = Object.keys(data);
    }
    return data || [];
  },

  async createCollection(name) {
    const res = await fetch('/api/collections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    return res;
  },

  async deleteCollection(name) {
    return fetch(`/api/collections/${encodeURIComponent(name)}`, { method: 'DELETE' });
  },

  async renameCollection(oldName, newName) {
    const res = await fetch(`/api/collections/${encodeURIComponent(oldName)}/endpoints`);
    if (!res.ok) throw new Error('No se pudo leer la colección');
    const endpoints = await res.json();

    const crtRes = await fetch('/api/collections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName })
    });
    if (!crtRes.ok) throw new Error('No se pudo crear la colección con el nuevo nombre');

    for (const ep of endpoints) {
      await fetch(`/api/collections/${encodeURIComponent(newName)}/endpoints`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ep)
      });
    }

    await this.deleteCollection(oldName);
  },

  // Endpoints
  async getEndpoints(collectionName) {
    const res = await fetch(`/api/collections/${encodeURIComponent(collectionName)}/endpoints`);
    if (!res.ok) return [];
    return res.json();
  },

  async saveEndpoint(collectionName, endpoint) {
    console.log('saveEndpoint called with:', endpoint);
    return fetch(`/api/collections/${encodeURIComponent(collectionName)}/endpoints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(endpoint)
    });
  },

  async deleteEndpoint(collectionName, endpointIndex) {
    return fetch(`/api/collections/${encodeURIComponent(collectionName)}/endpoints/${endpointIndex}`, {
      method: 'DELETE'
    });
  },

  // Enviar request
  async sendRequest(requestData) {
    const response = await fetch('/api/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestData)
    });
    return response.json();
  },

  // Environments
  async getEnvironments() {
    const res = await fetch('/api/environments');
    return res.json();
  },

  async createEnvironment(name) {
    const res = await fetch('/api/environments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    return res;
  },

  async updateEnvironment(name, variables) {
    const res = await fetch(`/api/environments/${encodeURIComponent(name)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variables })
    });
    return res;
  },

  async deleteEnvironment(name) {
    return fetch(`/api/environments/${encodeURIComponent(name)}`, { method: 'DELETE' });
  }
};

// ============================================
// 3. UTILIDADES DE UI
// ============================================
const UIUtils = {
  getRequestFormData() {
    // Get params
    const paramsRows = document.querySelectorAll('#paramsTableBody tr');
    const params = {};
    paramsRows.forEach(row => {
      const checkbox = row.querySelector('input[type="checkbox"]');
      if (!checkbox?.checked) return;
      const inputs = row.querySelectorAll('input[type="text"]');
      const key = inputs[0]?.value.trim();
      const value = inputs[1]?.value.trim();
      if (key) params[key] = value;
    });

    // Get headers
    const headersRows = document.querySelectorAll('#headersTableBody tr');
    const headers = {};
    console.log('Headers rows found:', headersRows.length);
    headersRows.forEach(row => {
      const checkbox = row.querySelector('input[type="checkbox"]');
      if (!checkbox?.checked) return;
      const inputs = row.querySelectorAll('input[type="text"]');
      const key = inputs[0]?.value.trim();
      const value = inputs[1]?.value.trim();
      console.log('Header key:', key, 'value:', value);
      if (key) headers[key] = value;
    });
    console.log('Final headers object:', headers);

    // Build URL with params
    let url = document.getElementById('url').value.trim();
    if (Object.keys(params).length > 0) {
      const urlObj = new URL(url.startsWith('http') ? url : 'https://' + url);
      Object.entries(params).forEach(([key, value]) => {
        urlObj.searchParams.append(key, value);
      });
      url = urlObj.toString().replace(/^https:\/\//, '');
    }

    return {
      url,
      method: document.getElementById('method').value,
      body: document.getElementById('body').value,
      headers
    };
  },

  getMethodClass(method) {
    const m = (method || '').toLowerCase();
    if (m === 'get') return 'method-get';
    if (m === 'post') return 'method-post';
    if (m === 'put') return 'method-put';
    if (m === 'patch') return 'method-patch';
    if (m === 'delete') return 'method-delete';
    if (m === 'head') return 'method-head';
    if (m === 'options') return 'method-options';
    return 'method-other';
  },

  highlightSelectedCollection(name) {
    document.querySelectorAll('.collection-header').forEach(h => {
      h.classList.toggle('active', h.dataset.name === name);
    });
  },

  closeMenus() {
    document.querySelectorAll('.collection-menu').forEach(menu => {
      menu.classList.remove('show');
    });
    document.getElementById('contextMenu')?.classList.add('hidden');
    AppState.activeMenu = null;
  },

  focusPrimaryInput() {
    const input = document.getElementById('url');
    input?.focus();
  },

  // Update the current endpoint info display
  updateCurrentEndpointInfo(collectionName, endpointName) {
    const infoEl = document.getElementById('currentEndpointInfo');
    const collectionEl = document.getElementById('endpointCollection');
    const nameEl = document.getElementById('endpointNameDisplay');

    if (collectionName) {
      collectionEl.textContent = collectionName;
      nameEl.textContent = endpointName || '(New request)';
      infoEl.classList.add('visible');
    } else {
      infoEl.classList.remove('visible');
    }
  },

  // Clear the current endpoint info
  clearCurrentEndpointInfo() {
    const infoEl = document.getElementById('currentEndpointInfo');
    infoEl.classList.remove('visible');
    AppState.currentEndpoint = null;
  }
};

// ============================================
// 4. MÓDULO DE MODALES
// ============================================
const ModalModule = {
  _overlayClickHandler: null,
  
  show(message, isError = false) {
    const overlay = document.getElementById('modalOverlay');
    const msgEl = document.getElementById('modalMessage');
    if (!overlay || !msgEl) return;

    // Remove old handler if exists
    if (this._overlayClickHandler) {
      overlay.removeEventListener('click', this._overlayClickHandler);
    }
    
    // Add click handler to close modal
    this._overlayClickHandler = (e) => {
      if (e.target === overlay) {
        this.hide();
      }
    };
    overlay.addEventListener('click', this._overlayClickHandler);

    msgEl.innerHTML = message;
    msgEl.style.color = isError ? '#dc3545' : '#333';
    UIUtils.closeMenus();
    document.body.classList.add('modal-open');
    overlay.classList.remove('hidden');
    AppState.isModalOpen = true;
  },

  showRename(oldName, onConfirm) {
    const overlay = document.getElementById('modalOverlay');
    const msgEl = document.getElementById('modalMessage');
    const input = document.getElementById('modalInput');
    const okBtn = document.getElementById('modalOkBtn');
    const cancelBtn = document.getElementById('modalCancelBtn');
    
    if (!overlay || !msgEl || !input || !okBtn) return;

    msgEl.textContent = 'New collection name:';
    input.value = oldName;
    input.classList.remove('hidden');
    
    const handleOk = () => {
      const newName = input.value.trim();
      if (newName && newName !== oldName) {
        onConfirm(newName);
      }
      this.hide();
    };

    okBtn.onclick = handleOk;
    cancelBtn.onclick = () => this.hide();
    input.onkeydown = (e) => {
      if (e.key === 'Enter') handleOk();
      if (e.key === 'Escape') this.hide();
    };

    UIUtils.closeMenus();
    document.body.classList.add('modal-open');
    overlay.classList.remove('hidden');
    AppState.isModalOpen = true;
    setTimeout(() => input.focus(), 100);
  },

  hide() {
    const overlay = document.getElementById('modalOverlay');
    const input = document.getElementById('modalInput');
    const okBtn = document.getElementById('modalOkBtn');
    const cancelBtn = document.getElementById('modalCancelBtn');
    
    if (overlay) {
      overlay.classList.add('hidden');
      if (this._overlayClickHandler) {
        overlay.removeEventListener('click', this._overlayClickHandler);
        this._overlayClickHandler = null;
      }
    }
    if (input) {
      input.classList.add('hidden');
      input.value = '';
    }
    if (okBtn) okBtn.onclick = null;
    if (cancelBtn) cancelBtn.onclick = null;
    
    document.body.classList.remove('modal-open');
    AppState.isModalOpen = false;
  }
};

// ============================================
// 5. MÓDULO DE BÚSQUEDA
// ============================================
const SearchModule = {
  init() {
    const searchInput = document.getElementById('searchInput');
    searchInput?.addEventListener('input', (e) => {
      AppState.searchQuery = e.target.value.toLowerCase();
      CollectionsModule.render(AppState.collections);
    });
  },

  filterCollections(collections) {
    if (!AppState.searchQuery) return collections;
    
    return collections.filter(col => 
      col.toLowerCase().includes(AppState.searchQuery)
    );
  },

  filterEndpoints(endpoints) {
    if (!AppState.searchQuery) return endpoints;
    
    return endpoints.filter(ep => 
      (ep.name && ep.name.toLowerCase().includes(AppState.searchQuery)) ||
      (ep.url && ep.url.toLowerCase().includes(AppState.searchQuery)) ||
      (ep.method && ep.method.toLowerCase().includes(AppState.searchQuery))
    );
  }
};

// ============================================
// 6. MÓDULO DE TABLAS (PARAMS & HEADERS)
// ============================================
const TablesModule = {
  createTableRow(tableBody, key = '', value = '', description = '', checked = true, isHeader = false) {
    const tr = document.createElement('tr');
    const inputClass = isHeader ? 'header-key' : 'param-key';
    const valueClass = isHeader ? 'header-value' : 'param-value';
    tr.innerHTML = `
      <td style="text-align: center;"><input type="checkbox" ${checked ? 'checked' : ''} /></td>
      <td><input type="text" class="${inputClass}" placeholder="Key" value="${key}" /></td>
      <td><input type="text" class="${valueClass}" placeholder="Value" value="${value}" /></td>
      <td><input type="text" placeholder="Description" value="${description}" /></td>
    `;

    const checkbox = tr.querySelector('input[type="checkbox"]');
    checkbox?.addEventListener('change', () => {
      if (!checkbox.checked) return;
      
      const rows = tableBody.querySelectorAll('tr');
      const lastRow = rows[rows.length - 1];
      if (!lastRow) return;

      const inputs = lastRow.querySelectorAll('input[type="text"]');
      const lastKey = (inputs[0]?.value || '').trim();
      const lastValue = (inputs[1]?.value || '').trim();

      if (lastKey !== '' || lastValue !== '') {
        tableBody.appendChild(this.createTableRow(tableBody));
      }
    });

    return tr;
  },

  renderParams(data = {}) {
    const tbody = document.getElementById('paramsTableBody');
    tbody.innerHTML = '';

    const entries = Object.entries(data);
    
    if (entries.length > 0) {
      entries.forEach(([key, value]) => {
        tbody.appendChild(this.createTableRow(tbody, key, value, '', true, true));
      });
      tbody.appendChild(this.createTableRow(tbody, '', '', '', false, true));
    } else {
      for (let i = 0; i < 3; i++) {
        tbody.appendChild(this.createTableRow(tbody, '', '', '', false, true));
      }
    }
  },

  renderHeaders(data = {}) {
    console.log('renderHeaders received:', data);
    const tbody = document.getElementById('headersTableBody');
    tbody.innerHTML = '';

    const entries = Object.entries(data);
    
    if (entries.length > 0) {
      entries.forEach(([key, value]) => {
        tbody.appendChild(this.createTableRow(tbody, key, value, '', true, false));
      });
      tbody.appendChild(this.createTableRow(tbody, '', '', '', false, false));
    } else {
      for (let i = 0; i < 3; i++) {
        tbody.appendChild(this.createTableRow(tbody, '', '', '', false, false));
      }
    }
  },

  loadEndpoint(endpoint) {
    console.log('Loading endpoint:', endpoint);
    this.renderHeaders(endpoint.headers || {});
    this.renderParams(endpoint.params || {});
    document.getElementById('body').value = endpoint.body || '';
    document.getElementById('url').value = endpoint.url || '';
    document.getElementById('method').value = endpoint.method || 'GET';
  }
};

// ============================================
// 7. MÓDULO DE COLECCIONES
// ============================================
const CollectionsModule = {
  container: null,

  async init() {
    this.container = document.getElementById('collectionsList');
    await this.load();
  },

  async load() {
    console.log('[debug] CollectionsModule.load start');
    UIUtils.closeMenus();
    
    try {
      AppState.collections = await ApiService.getCollections();
      this.render(AppState.collections);
    } catch (e) {
      console.error('Failed to load collections', e);
      this.render([]);
    }

    TablesModule.renderHeaders();
    TablesModule.renderParams();
    
    console.log('[debug] CollectionsModule.load end');
  },

  render(collections) {
    if (!this.container) return;
    this.container.innerHTML = '';

    const filteredCollections = SearchModule.filterCollections(collections);

    filteredCollections.forEach(col => {
      const wrapper = this.createCollectionElement(col);
      this.container.appendChild(wrapper);
    });

    if (filteredCollections.length === 0 && AppState.searchQuery) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'empty-message';
      emptyMsg.textContent = 'No results found';
      emptyMsg.style.cssText = 'padding: 20px; text-align: center; color: #666; font-size: 12px;';
      this.container.appendChild(emptyMsg);
    }
  },

  createCollectionElement(name) {
    const wrapper = document.createElement('div');
    wrapper.className = 'collection';

    // Header
    const header = document.createElement('div');
    header.className = 'collection-header';
    header.dataset.name = name;
    header.innerHTML = `
      <span class="folder-icon">📁</span>
      <span class="collection-title">${this.escapeHtml(name)}</span>
      <span class="expand-icon">▶</span>
    `;

    // Menu button & menu
    const menuBtn = this.createMenuButton();
    const menu = this.createCollectionMenu(name);
    
    header.appendChild(menuBtn);
    header.appendChild(menu);

    // Endpoints list
    const endpointsUl = document.createElement('ul');
    endpointsUl.className = 'endpoints-list';
    endpointsUl.style.display = 'none';

    // Events
    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleMenu(menu, menuBtn);
    });
    menu.addEventListener('click', (e) => e.stopPropagation());

    // Double-click to rename
    header.addEventListener('dblclick', (e) => {
      if (e.target === menuBtn || menuBtn.contains(e.target)) return;
      this.startInlineRename(header, name);
    });

    header.addEventListener('click', () => {
      UIUtils.closeMenus();
      this.toggleCollection(header, endpointsUl, name);
    });

    wrapper.appendChild(header);
    wrapper.appendChild(endpointsUl);

    // Auto-expand if selected
    if (AppState.selectedCollection === name) {
      header.click();
    }

    return wrapper;
  },

  // Inline rename for collection
  startInlineRename(header, oldName) {
    const titleSpan = header.querySelector('.collection-title');
    if (!titleSpan) return;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'collection-title-input';
    input.value = oldName;

    // Replace title with input
    titleSpan.style.display = 'none';
    header.insertBefore(input, titleSpan.nextSibling);
    input.focus();
    input.select();

    const finishRename = async (save) => {
      const newName = input.value.trim();
      
      if (save && newName && newName !== oldName) {
        try {
          await ApiService.renameCollection(oldName, newName);
          await this.load();
        } catch (err) {
          ModalModule.show(err.message, true);
        }
      } else {
        // Just restore the title
        titleSpan.style.display = '';
        input.remove();
      }
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        finishRename(true);
      } else if (e.key === 'Escape') {
        finishRename(false);
      }
    });

    input.addEventListener('blur', () => {
      finishRename(true);
    });

    input.addEventListener('click', (e) => e.stopPropagation());
  },

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },

  createMenuButton() {
    const btn = document.createElement('button');
    btn.className = 'menu-button';
    btn.innerHTML = '⋯';
    btn.title = 'Options';
    return btn;
  },

  createCollectionMenu(collectionName) {
    const menu = document.createElement('div');
    menu.className = 'collection-menu';
    menu.innerHTML = `
      <ul>
        <li class="col-rename">Rename</li>
        <li class="col-delete danger">Delete</li>
      </ul>
    `;

    menu.querySelector('.col-delete').addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.deleteCollection(collectionName);
    });

    menu.querySelector('.col-rename').addEventListener('click', async (e) => {
      e.stopPropagation();
      this.showRenamePrompt(collectionName);
    });

    return menu;
  },

  toggleMenu(menu, button) {
    UIUtils.closeMenus();
    
    const rect = button.getBoundingClientRect();
    menu.style.top = `${rect.bottom + 4}px`;
    menu.style.left = `${rect.left - 120}px`;
    menu.classList.add('show');
    AppState.activeMenu = menu;
  },

  async toggleCollection(header, endpointsUl, collectionName) {
    const isShown = endpointsUl.style.display === 'block';
    
    if (isShown) {
      endpointsUl.style.display = 'none';
      header.classList.remove('expanded');
    } else {
      const endpoints = await ApiService.getEndpoints(collectionName);
      this.renderEndpoints(endpointsUl, endpoints, collectionName);
      endpointsUl.style.display = 'block';
      header.classList.add('expanded');
      
      AppState.selectedCollection = collectionName;
      UIUtils.highlightSelectedCollection(collectionName);
    }
  },

  renderEndpoints(container, endpoints, collectionName) {
    container.innerHTML = '';

    const filteredEndpoints = SearchModule.filterEndpoints(endpoints);

    filteredEndpoints.forEach((ep, index) => {
      const li = document.createElement('li');
      li.className = 'endpoint-item';
      li.dataset.idx = index;

      // Method badge
      const badge = document.createElement('span');
      badge.className = `method-badge ${UIUtils.getMethodClass(ep.method)}`;
      badge.textContent = ep.method;

      // Name/URL
      const nameSpan = document.createElement('span');
      nameSpan.className = 'endpoint-name';
      nameSpan.textContent = ep.name || ep.url || 'Unnamed';

      // Menu button
      const menuBtn = this.createMenuButton();
      const menu = document.createElement('div');
      menu.className = 'collection-menu';
      menu.innerHTML = `
        <ul>
          <li class="endpoint-curl">Get cURL</li>
          <li class="endpoint-delete danger">Delete</li>
        </ul>
      `;

      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleMenu(menu, menuBtn);
      });
      menu.addEventListener('click', (e) => e.stopPropagation());

      menu.querySelector('.endpoint-delete').addEventListener('click', async (e) => {
        e.stopPropagation();
        await this.deleteEndpoint(collectionName, index);
      });

      menu.querySelector('.endpoint-curl').addEventListener('click', (e) => {
        e.stopPropagation();
        CollectionsModule.generateCurl(ep);
      });

      li.addEventListener('click', () => {
        document.querySelectorAll('.endpoint-item').forEach(x => x.classList.remove('active'));
        li.classList.add('active');
        
        document.getElementById('url').value = ep.url;
        document.getElementById('method').value = ep.method;
        TablesModule.loadEndpoint(ep);
        
        // Update current endpoint info
        AppState.currentEndpoint = { ...ep, collectionName };
        UIUtils.updateCurrentEndpointInfo(collectionName, ep.name || ep.url);
      });

      // Double-click to rename endpoint
      li.addEventListener('dblclick', (e) => {
        if (e.target === menuBtn || menuBtn.contains(e.target) || 
            badge.contains(e.target) || menu.contains(e.target)) return;
        this.startEndpointRename(li, nameSpan, ep, index, collectionName);
      });

      li.appendChild(badge);
      li.appendChild(nameSpan);
      li.appendChild(menuBtn);
      li.appendChild(menu);
      container.appendChild(li);
    });

    if (filteredEndpoints.length === 0 && AppState.searchQuery) {
      const emptyMsg = document.createElement('li');
      emptyMsg.textContent = 'No matching endpoints';
      emptyMsg.style.cssText = 'padding: 12px 36px; color: #666; font-size: 11px; font-style: italic;';
      container.appendChild(emptyMsg);
    }
  },

  async deleteCollection(name) {
    try {
      const res = await ApiService.deleteCollection(name);
      if (!res.ok) {
        const err = await res.json();
        ModalModule.show(err.error || 'Error deleting collection', true);
        return;
      }

      if (AppState.selectedCollection === name) {
        AppState.selectedCollection = null;
      }

      await this.load();
    } catch (err) {
      ModalModule.show('Error: ' + err.message, true);
    }
  },

  showRenamePrompt(name) {
    // Ahora usa inline rename en lugar del modal
    const header = document.querySelector(`.collection-header[data-name="${name}"]`);
    if (header) {
      this.startInlineRename(header, name);
    }
  },

  // Inline rename for endpoint
  startEndpointRename(li, nameSpan, endpoint, index, collectionName) {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'endpoint-name-input';
    input.value = endpoint.name || endpoint.url || '';

    // Hide the name span and add input
    nameSpan.style.display = 'none';
    li.insertBefore(input, nameSpan);
    input.focus();
    input.select();

    const finishRename = async (save) => {
      const newName = input.value.trim();
      
      if (save && newName && newName !== (endpoint.name || endpoint.url)) {
        try {
          // Get all endpoints, rename the specific one, save back
          const endpoints = await ApiService.getEndpoints(collectionName);
          const updatedEndpoint = { ...endpoints[index], name: newName };
          
          // Delete old and save new
          await ApiService.deleteEndpoint(collectionName, index);
          await ApiService.saveEndpoint(collectionName, updatedEndpoint);
          
          await this.load();
          
          // Re-select the endpoint
          setTimeout(() => {
            const newLi = document.querySelector(`.endpoint-item[data-idx="${index}"]`);
            if (newLi) {
              newLi.click();
            }
          }, 100);
        } catch (err) {
          ModalModule.show(err.message, true);
        }
      } else {
        // Just restore the name span
        nameSpan.style.display = '';
        input.remove();
      }
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        finishRename(true);
      } else if (e.key === 'Escape') {
        finishRename(false);
      }
    });

    input.addEventListener('blur', () => {
      finishRename(true);
    });

    input.addEventListener('click', (e) => e.stopPropagation());
  },

  async deleteEndpoint(collectionName, index) {
    try {
      const res = await ApiService.deleteEndpoint(collectionName, index);
      if (!res.ok) {
        const err = await res.json();
        ModalModule.show(err.error || 'Error deleting endpoint', true);
        return;
      }
      await this.load();
      UIUtils.focusPrimaryInput();
    } catch (err) {
      ModalModule.show('Error: ' + err.message, true);
    }
  },

  // Generate cURL from endpoint
  generateCurl(endpoint) {
    let curl = 'curl';
    
    // Method
    if (endpoint.method && endpoint.method !== 'GET') {
      curl += ` -X ${endpoint.method}`;
    }
    
    // URL
    curl += ` '${endpoint.url}'`;
    
    // Headers
    if (endpoint.headers) {
      Object.entries(endpoint.headers).forEach(([key, value]) => {
        if (key && value) {
          curl += ` \\\n  -H '${key}: ${value}'`;
        }
      });
    }
    
    // Body
    if (endpoint.body) {
      curl += ` \\\n  --data '${endpoint.body}'`;
    }
    
    // Show in modal or copy to clipboard
    ModalModule.show(`<pre style="background:#f5f5f5;padding:10px;overflow:auto;max-height:200px;">${escapeHtml(curl)}</pre><p style="margin-top:10px;">cURL copied to clipboard!</p>`, false);
    
    // Copy to clipboard
    navigator.clipboard.writeText(curl).catch(console.error);
  }
};

// ============================================
// 8. MÓDULO DE PETICIONES HTTP
// ============================================
const CURLParser = {
  // Parse a cURL command into request data
  parse(curlString) {
    try {
      // Keep original
      let curl = curlString.trim();
      
      // Remove 'curl' prefix
      curl = curl.replace(/^curl\s+/i, '');
      
      // Extract method
      let method = 'GET';
      const methodMatch = curl.match(/-X\s+(\w+)/i);
      if (methodMatch) {
        method = methodMatch[1].toUpperCase();
      }
      
      // Check for common HTTP methods if no -X
      if (!methodMatch) {
        if (/\bPOST\b/i.test(curl)) method = 'POST';
        else if (/\bPUT\b/i.test(curl)) method = 'PUT';
        else if (/\bDELETE\b/i.test(curl)) method = 'DELETE';
        else if (/\bPATCH\b/i.test(curl)) method = 'PATCH';
      }
      
      // Extract URL - simple approach
      let url = '';
      
      // Try to find URL between quotes or without quotes
      const urlPatterns = [
        /'((?:https?|http):\/\/[^']+)'/,
        /"((?:https?|http):\/\/[^"]+)"/,
        /(https?:\/\/[^\s'"]+)/,
        /(localhost:[^\s'"]+)/i
      ];
      
      for (const pattern of urlPatterns) {
        const match = curl.match(pattern);
        if (match) {
          url = match[1];
          break;
        }
      }
      
      // Add http:// for localhost if needed
      if (url.startsWith('localhost')) {
        url = 'http://' + url;
      }
      
      // Clean URL
      if (url) {
        url = url.replace(/[;|>].*/, '').trim();
      }
      
      if (!url) {
        throw new Error('Could not find URL in cURL command');
      }
      
      // Extract headers - LINE BY LINE
      const headers = {};
      
      // Split by lines and process each
      const lines = curl.split(/\r?\n/);
      
      for (const line of lines) {
        // Look for -H at start or after spaces
        const hMatch = line.match(/-H\s+['"]?(.+?)['"]?\s*$/i);
        if (hMatch) {
          let headerContent = hMatch[1].trim();
          
          // Find first colon
          const colonPos = headerContent.indexOf(':');
          if (colonPos > 0) {
            const key = headerContent.substring(0, colonPos).trim();
            const value = headerContent.substring(colonPos + 1).trim();
            
            // Remove surrounding quotes from value
            const cleanValue = value.replace(/^['"]|['"]$/g, '');
            
            if (key && cleanValue) {
              headers[key] = cleanValue;
            }
          }
        }
      }
      
      // If no headers found, try alternative pattern
      if (Object.keys(headers).length === 0) {
        const allHeaders = curl.match(/-H\s+['"]?([^\n]+?)['"]?/gi) || [];
        for (let h of allHeaders) {
          let headerContent = h.replace(/^-H\s+/i, '').trim();
          const colonPos = headerContent.indexOf(':');
          if (colonPos > 0) {
            const key = headerContent.substring(0, colonPos).trim();
            const value = headerContent.substring(colonPos + 1).trim().replace(/^['"]|['"]$/g, '');
            if (key && value) {
              headers[key] = value;
            }
          }
        }
      }
      
      // Extract body
      let body = '';
      
      // Try --data variants
      const bodyPatterns = [
        /--data-binary\s+'([^']*)'/,
        /--data-raw\s+'([^']*)'/,
        /--data\s+'([^']*)'/,
        /-d\s+'([^']*)'/,
        /--data-binary\s+"([^"]*)"/,
        /--data-raw\s+"([^"]*)"/,
        /--data\s+"([^"]*)"/,
        /-d\s+"([^"]*)"/
      ];
      
      for (const pattern of bodyPatterns) {
        const match = curl.match(pattern);
        if (match) {
          body = match[1];
          if (method === 'GET') method = 'POST';
          break;
        }
      }
      
      return {
        url,
        method,
        headers,
        body,
        name: url
      };
      
    } catch (err) {
      throw new Error('Failed to parse cURL: ' + err.message);
    }
  }
};

const RequestModule = {
  async send() {
    const statusLine = document.getElementById('statusLine');

    try {
      statusLine.textContent = 'Sending...';
      statusLine.className = 'info';
      
      let data = UIUtils.getRequestFormData();
      
      // Replace environment variables in URL, headers, and body
      if (AppState.selectedEnvironment) {
        data.url = EnvironmentsModule.replaceVariables(data.url);
        const newHeaders = {};
        for (const [key, value] of Object.entries(data.headers || {})) {
          newHeaders[EnvironmentsModule.replaceVariables(key)] = EnvironmentsModule.replaceVariables(value);
        }
        data.headers = newHeaders;
        data.body = EnvironmentsModule.replaceVariables(data.body);
      }
      
      const result = await ApiService.sendRequest(data);
      
      // Mostrar status en la esquina superior derecha
      const status = result.status || result.statusCode || 200;
      const statusText = result.statusText || this.getStatusText(status);
      statusLine.textContent = `${status} ${statusText}`;
      statusLine.className = this.getStatusClass(status);
      
      // Mostrar body
      let body = result.body;
      if (typeof body === 'object') {
        body = JSON.stringify(body, null, 2);
      }
      document.getElementById('responseBody').textContent = body || '(No response body)';
    } catch (err) {
      statusLine.textContent = 'Error';
      statusLine.className = 'error';
      document.getElementById('responseBody').textContent = 'Error: ' + err.message;
    }
  },

  getStatusClass(status) {
    if (status >= 200 && status < 300) return 'success';
    if (status >= 300 && status < 400) return 'info';
    if (status >= 400 && status < 500) return 'error';
    if (status >= 500) return 'error';
    return 'info';
  },

  getStatusText(status) {
    const statusTexts = {
      200: 'OK',
      201: 'Created',
      204: 'No Content',
      301: 'Moved Permanently',
      302: 'Found',
      304: 'Not Modified',
      400: 'Bad Request',
      401: 'Unauthorized',
      403: 'Forbidden',
      404: 'Not Found',
      405: 'Method Not Allowed',
      500: 'Internal Server Error',
      502: 'Bad Gateway',
      503: 'Service Unavailable'
    };
    return statusTexts[status] || '';
  },

  async save() {
    if (!AppState.selectedCollection) {
      ModalModule.show('Select a collection first', true);
      return;
    }

    UIUtils.closeMenus();
    const data = UIUtils.getRequestFormData();
    const endpointName = document.getElementById('endpointName')?.value.trim();

    console.log('Saving endpoint with data:', data);

    try {
      await ApiService.saveEndpoint(AppState.selectedCollection, {
        ...data,
        name: endpointName || data.url
      });
      
      console.log('Endpoint saved');
      await CollectionsModule.load();
      
      // Re-expand la colección
      setTimeout(() => {
        const header = document.querySelector(`.collection-header[data-name="${AppState.selectedCollection}"]`);
        if (header && !header.classList.contains('expanded')) {
          header.click();
        }
      }, 100);
      
      UIUtils.highlightSelectedCollection(AppState.selectedCollection);
      UIUtils.focusPrimaryInput();
    } catch (err) {
      ModalModule.show(err.error || 'Error saving endpoint', true);
    }
  },

  // Save current request state (updates existing or creates new)
  async saveCurrent() {
    // Get current endpoint info if we have one loaded
    const url = document.getElementById('url').value.trim();
    if (!url) {
      ModalModule.show('Enter a URL first', true);
      return;
    }

    // If we have a current endpoint loaded, update it; otherwise create new
    if (AppState.currentEndpoint && AppState.selectedCollection) {
      // Update existing endpoint - we need to find it and update
      try {
        const endpoints = await ApiService.getEndpoints(AppState.selectedCollection);
        const endpointIndex = endpoints.findIndex(ep => 
          ep.url === AppState.currentEndpoint.url && 
          ep.method === AppState.currentEndpoint.method
        );
        
        if (endpointIndex >= 0) {
          // Delete old and save new with updated data
          const data = UIUtils.getRequestFormData();
          const endpointName = document.getElementById('endpointName')?.value.trim();
          
          await ApiService.deleteEndpoint(AppState.selectedCollection, endpointIndex);
          await ApiService.saveEndpoint(AppState.selectedCollection, {
            url: data.url,
            method: data.method,
            headers: data.headers,
            body: data.body,
            name: endpointName || data.url
          });
          
          await CollectionsModule.load();
          ModalModule.show('Endpoint updated!', false);
        } else {
          // Endpoint not found, create new
          await this.save();
        }
      } catch (err) {
        ModalModule.show('Error updating endpoint: ' + err.message, true);
      }
    } else {
      // No endpoint loaded, require collection selection first
      if (!AppState.selectedCollection) {
        ModalModule.show('Select a collection first, then save', true);
        return;
      }
      await this.save();
    }
  }
};

// ============================================
// 9. MÓDULO DE NUEVA COLECCIÓN
// ============================================
const NewCollectionModule = {
  async create() {
    // Esta función ya no se usa - la creación de colección es automática
    // Se mantiene por compatibilidad pero no hace nada
    console.log('Use + New button to create collection');
  }
};

// ============================================
// 9.1 MÓDULO DE IMPORTAR CURL
// ============================================
const CURLImportModule = {
  async import() {
    const curlInput = document.getElementById('curlInput');
    const curlString = curlInput.value.trim();
    
    if (!curlString) {
      ModalModule.show('Paste a cURL command first', true);
      return;
    }
    
    // Check if it's actually a curl command
    if (!curlString.toLowerCase().startsWith('curl') && !curlString.includes('curl ')) {
      ModalModule.show('Not a valid cURL command', true);
      return;
    }
    
    try {
      const requestData = CURLParser.parse(curlString);
      
      // Check if a collection is selected
      if (!AppState.selectedCollection) {
        ModalModule.show('Select or create a collection first', true);
        return;
      }
      
      // Load the request data into the form
      document.getElementById('url').value = requestData.url;
      document.getElementById('method').value = requestData.method;
      document.getElementById('body').value = requestData.body || '';
      
      // DEBUG: Log headers before rendering
      console.log('>>> CURL IMPORT - Headers to render:', requestData.headers);
      console.log('>>> CURL IMPORT - Body:', requestData.body);
      
      // Load headers into the table
      TablesModule.renderHeaders(requestData.headers || {});
      
      // If headers exist, switch to Headers tab to show them
      if (requestData.headers && Object.keys(requestData.headers).length > 0) {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        document.querySelector('.tab[data-target="headersTab"]')?.classList.add('active');
        document.getElementById('headersTab')?.classList.add('active');
      }
      
      // Clear params
      TablesModule.renderParams({});
      
      // Auto-save to the selected collection
      await ApiService.saveEndpoint(AppState.selectedCollection, {
        url: requestData.url,
        method: requestData.method,
        headers: requestData.headers || {},
        body: requestData.body || '',
        name: requestData.url
      });
      
      // Clear input
      curlInput.value = '';
      
      // Reload collections
      await CollectionsModule.load();
      
      // Re-select the collection and expand it
      setTimeout(() => {
        const header = document.querySelector(`.collection-header[data-name="${AppState.selectedCollection}"]`);
        if (header) {
          if (!header.classList.contains('expanded')) {
            header.click();
          }
          // Select the newly added endpoint
          const endpoints = header.nextElementSibling?.querySelectorAll('.endpoint-item');
          if (endpoints && endpoints.length > 0) {
            endpoints[endpoints.length - 1].classList.add('active');
          }
        }
      }, 100);
      
      // Show success message
      ModalModule.show(`Imported and saved: ${requestData.method} ${requestData.url}`, false);
      
    } catch (err) {
      ModalModule.show(err.message, true);
    }
  }
};

// ============================================
// 10. MÓDULO DE ENVIRONMENTS
// ============================================
const EnvironmentsModule = {
  container: null,

  async init() {
    this.container = document.getElementById('environmentsList');
    await this.load();
  },

  async load() {
    try {
      AppState.environments = await ApiService.getEnvironments();
      this.render(AppState.environments);
      this.updateDropdown();
    } catch (e) {
      console.error('Failed to load environments', e);
    }
  },

  render(environments) {
    if (!this.container) return;
    this.container.innerHTML = '';

    environments.forEach(env => {
      const wrapper = document.createElement('div');
      wrapper.className = 'environment';
      wrapper.dataset.name = env.name;
      
      // Header
      const header = document.createElement('div');
      header.className = 'environment-header';
      header.innerHTML = `
        <span class="env-icon">🌍</span>
        <span class="environment-title">${this.escapeHtml(env.name)}</span>
      `;
      
      // Menu button
      const menuBtn = document.createElement('button');
      menuBtn.className = 'menu-button';
      menuBtn.innerHTML = '⋯';
      menuBtn.title = 'Options';
      
      const menu = document.createElement('div');
      menu.className = 'collection-menu';
      menu.innerHTML = `
        <ul>
          <li class="env-edit">Edit Variables</li>
          <li class="env-delete danger">Delete</li>
        </ul>
      `;
      
      menuBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.toggleMenu(menu, menuBtn);
      });
      
      menu.addEventListener('click', (e) => e.stopPropagation());
      
      menu.querySelector('.env-delete').addEventListener('click', (e) => {
        e.stopPropagation();
        this.deleteEnvironment(env.name);
      });
      
      menu.querySelector('.env-edit').addEventListener('click', (e) => {
        e.stopPropagation();
        this.editEnvironment(env.name);
      });
      
      header.appendChild(menuBtn);
      header.appendChild(menu);
      
      // Variables preview
      const variablesDiv = document.createElement('div');
      variablesDiv.className = 'environment-variables';
      if (env.variables && env.variables.length > 0) {
        env.variables.slice(0, 3).forEach(v => {
          const varSpan = document.createElement('span');
          varSpan.className = 'env-var';
          varSpan.textContent = `${v.key}: ${v.value}`;
          variablesDiv.appendChild(varSpan);
        });
        if (env.variables.length > 3) {
          const moreSpan = document.createElement('span');
          moreSpan.className = 'env-var-more';
          moreSpan.textContent = `+${env.variables.length - 3} more`;
          variablesDiv.appendChild(moreSpan);
        }
      } else {
        variablesDiv.innerHTML = '<span class="env-no-vars">No variables</span>';
      }
      
      // Click to select
      header.addEventListener('click', () => {
        this.selectEnvironment(env.name);
      });
      
      wrapper.appendChild(header);
      wrapper.appendChild(variablesDiv);
      this.container.appendChild(wrapper);
    });

    // Add new environment button
    const addBtn = document.createElement('div');
    addBtn.className = 'environment-add';
    addBtn.innerHTML = '+ New Environment';
    addBtn.id = 'addEnvironmentBtn';
    this.container.appendChild(addBtn);
  },

  toggleMenu(menu, button) {
    UIUtils.closeMenus();
    
    const rect = button.getBoundingClientRect();
    menu.style.top = `${rect.bottom + 4}px`;
    menu.style.left = `${rect.left - 100}px`;
    menu.classList.add('show');
    AppState.activeMenu = menu;
  },

  async deleteEnvironment(name) {
    try {
      await ApiService.deleteEnvironment(name);
      if (AppState.selectedEnvironment === name) {
        AppState.selectedEnvironment = null;
      }
      await this.load();
    } catch (err) {
      ModalModule.show('Error: ' + err.message, true);
    }
  },

  editEnvironment(name) {
    // Switch to Environment tab and load variables
    this.selectEnvironment(name);
  },

  updateDropdown() {
    const select = document.getElementById('environmentSelect');
    select.innerHTML = '<option value="">No Environment</option>';
    
    AppState.environments.forEach(env => {
      const option = document.createElement('option');
      option.value = env.name;
      option.textContent = env.name;
      select.appendChild(option);
    });

    // Set current selection
    if (AppState.selectedEnvironment) {
      select.value = AppState.selectedEnvironment;
    }
  },

  async createEnvironment() {
    // Create a new environment and select it to show editor
    const timestamp = Date.now();
    const defaultName = `New Environment`;
    
    try {
      const res = await ApiService.createEnvironment(defaultName);
      if (!res.ok) {
        const err = await res.json();
        ModalModule.show(err.error || 'Error creating environment', true);
        return;
      }
      
      await this.load();
      
      // Select the new environment to show editor
      this.selectEnvironment(defaultName);
    } catch (err) {
      ModalModule.show('Error: ' + err.message, true);
    }
  },

  selectEnvironment(name) {
    AppState.selectedEnvironment = name;
    this.updateDropdown();
    document.getElementById('environmentSelect').value = name;
    
    // Show environment tab
    const env = AppState.environments.find(e => e.name === name);
    
    if (name && env) {
      // Switch to Environment tab
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      document.querySelector('.tab[data-target="envTab"]')?.classList.add('active');
      document.getElementById('envTab')?.classList.add('active');
      
      document.getElementById('envPanelTitle').textContent = env.name;
      this.renderEnvVariables(env.variables || []);
    }
    
    // Highlight selected in sidebar
    document.querySelectorAll('.environment').forEach(item => {
      item.classList.toggle('active', item.dataset.name === name);
    });
  },

  renderEnvVariables(variables) {
    const tbody = document.getElementById('envVarsTableBody');
    tbody.innerHTML = '';
    
    // Add existing variables
    variables.forEach(v => {
      this.addEnvVarRow(tbody, v.key, v.value);
    });
    
    // Add one empty row
    this.addEnvVarRow(tbody, '', '');
  },

  addEnvVarRow(tbody, key = '', value = '') {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><input type="checkbox" checked /></td>
      <td><input type="text" class="env-var-key" value="${this.escapeHtml(key)}" placeholder="Key" /></td>
      <td><input type="text" class="env-var-value" value="${this.escapeHtml(value)}" placeholder="Value" /></td>
      <td><button class="env-var-delete" style="background:none;border:none;color:#888;cursor:pointer;font-size:16px;">×</button></td>
    `;
    
    tr.querySelector('.env-var-delete').addEventListener('click', () => {
      tr.remove();
      this.saveEnvVariables();
    });
    
    // Auto-save on change
    tr.querySelectorAll('input').forEach(input => {
      input.addEventListener('change', () => this.saveEnvVariables());
      input.addEventListener('blur', () => this.saveEnvVariables());
    });
    
    tbody.appendChild(tr);
  },

  async saveEnvVariables() {
    console.log('[DEBUG] Saving environment variables...');
    const tbody = document.getElementById('envVarsTableBody');
    const rows = tbody.querySelectorAll('tr');
    const variables = [];
    
    rows.forEach(row => {
      const key = row.querySelector('.env-var-key')?.value?.trim();
      const value = row.querySelector('.env-var-value')?.value?.trim();
      if (key) {
        variables.push({ key, value });
      }
    });
    
    console.log('[DEBUG] Variables to save:', variables);
    console.log('[DEBUG] Selected environment:', AppState.selectedEnvironment);
    
    if (AppState.selectedEnvironment) {
      try {
        const res = await ApiService.updateEnvironment(AppState.selectedEnvironment, variables);
        console.log('[DEBUG] Save response:', res.status);
        
        // Update local state
        const env = AppState.environments.find(e => e.name === AppState.selectedEnvironment);
        if (env) env.variables = variables;
        
        console.log('[DEBUG] Environment variables saved successfully');
      } catch (err) {
        console.error('[DEBUG] Failed to save variables:', err);
      }
    }
  },

  getSelectedEnvironment() {
    if (!AppState.selectedEnvironment) return null;
    return AppState.environments.find(e => e.name === AppState.selectedEnvironment);
  },

  replaceVariables(text) {
    if (!text || !AppState.selectedEnvironment) return text;
    
    const env = this.getSelectedEnvironment();
    if (!env || !env.variables) return text;

    let result = text;
    env.variables.forEach(variable => {
      if (variable.key) {
        const pattern = new RegExp(`\\{\\{${variable.key}\\}\\}`, 'g');
        result = result.replace(pattern, variable.value || '');
      }
    });
    return result;
  },

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
};

// ============================================
// 11. EVENT LISTENERS
// ============================================
function initEventListeners() {
  // Send request button
  document.getElementById('sendBtn').addEventListener('click', () => RequestModule.send());

  // Save endpoint button (sidebar)
  document.getElementById('saveEndpointBtn').addEventListener('click', () => RequestModule.save());

  // Save current endpoint button (next to Send)
  document.getElementById('saveCurrentBtn')?.addEventListener('click', () => RequestModule.saveCurrent());

  // New button - create empty collection
  document.getElementById('newBtn')?.addEventListener('click', async () => {
    try {
      // Generate a default name for the new collection
      const timestamp = Date.now();
      const defaultName = `New Collection ${timestamp}`;
      
      const res = await ApiService.createCollection(defaultName);
      if (!res.ok) {
        const err = await res.json();
        ModalModule.show(err.error || 'Error creating collection', true);
        return;
      }

      await CollectionsModule.load();

      // Auto-select and expand new collection, start inline rename
      setTimeout(() => {
        const header = document.querySelector(`.collection-header[data-name="${defaultName}"]`);
        if (header) {
          // Click to expand
          header.click();
          // Start inline rename after expansion
          setTimeout(() => {
            CollectionsModule.startInlineRename(header, defaultName);
          }, 150);
        }
      }, 100);
    } catch (err) {
      ModalModule.show('Error: ' + err.message, true);
    }
  });

  // Request URL - Enter key sends request
  document.getElementById('url')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') RequestModule.send();
  });

  // Modal buttons
  document.getElementById('modalOkBtn')?.addEventListener('click', () => ModalModule.hide());
  document.getElementById('modalCancelBtn')?.addEventListener('click', () => ModalModule.hide());

  // Close menus on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      UIUtils.closeMenus();
      ModalModule.hide();
    }
  });

  // Tabs navigation
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      
      tab.classList.add('active');
      const targetId = tab.dataset.target;
      document.getElementById(targetId)?.classList.add('active');
    });
  });

  // Close menus when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.collection-menu') && !e.target.closest('.menu-button')) {
      UIUtils.closeMenus();
    }
  });

  // Import CURL button
  document.getElementById('importCurlBtn')?.addEventListener('click', () => {
    CURLImportModule.import();
  });

  // Import CURL - Enter key imports
  document.getElementById('curlInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') CURLImportModule.import();
  });

  // Environment dropdown change
  document.getElementById('environmentSelect')?.addEventListener('change', (e) => {
    const envName = e.target.value;
    if (envName) {
      EnvironmentsModule.selectEnvironment(envName);
    } else {
      AppState.selectedEnvironment = null;
      document.getElementById('envPanel').style.display = 'none';
    }
  });

  // Autocomplete for environment variables
  let envAutocompleteShown = false;
  const envAutocomplete = document.createElement('div');
  envAutocomplete.className = 'env-autocomplete';
  envAutocomplete.style.display = 'none';
  document.body.appendChild(envAutocomplete);

  function showEnvAutocomplete(input, variables) {
    if (!variables || variables.length === 0) return;
    
    envAutocomplete.innerHTML = '';
    variables.forEach(v => {
      const item = document.createElement('div');
      item.className = 'env-autocomplete-item';
      item.textContent = `{{${v.key}}}`;
      item.addEventListener('click', () => {
        const start = input.selectionStart;
        const value = input.value;
        // Find the {{ and replace with full variable
        const before = value.substring(0, start);
        const after = value.substring(start);
        const match = before.match(/\{\{([^\}]*)$/);
        if (match) {
          input.value = before.substring(0, before.length - match[0].length) + `{{${v.key}}}` + after;
          input.setSelectionRange(input.value.length, input.value.length);
        }
        envAutocomplete.style.display = 'none';
        envAutocompleteShown = false;
      });
      envAutocomplete.appendChild(item);
    });
    
    const rect = input.getBoundingClientRect();
    envAutocomplete.style.top = `${rect.bottom + 4}px`;
    envAutocomplete.style.left = `${rect.left}px`;
    envAutocomplete.style.display = 'block';
    envAutocompleteShown = true;
  }

  function hideEnvAutocomplete() {
    envAutocomplete.style.display = 'none';
    envAutocompleteShown = false;
  }

  // Create tooltip for variable values
  const envTooltip = document.createElement('div');
  envTooltip.className = 'env-tooltip';
  envTooltip.style.display = 'none';
  document.body.appendChild(envTooltip);

  function showEnvTooltip(element, value) {
    if (!value) return;
    const rect = element.getBoundingClientRect();
    envTooltip.textContent = value;
    envTooltip.style.top = `${rect.bottom + 4}px`;  // Below instead of above
    envTooltip.style.left = `${rect.left}px`;
    envTooltip.style.display = 'block';
  }

  function hideEnvTooltip() {
    envTooltip.style.display = 'none';
  }

  // Monitor inputs for {{variable}} and show tooltip on hover
  function setupVariableTooltip(input) {
    if (!input) return;
    
    input.addEventListener('mouseover', (e) => {
      const value = e.target.value;
      const cursor = e.target.selectionStart;
      
      // Find if cursor is on a {{variable}}
      const regex = /\{\{([^}]+)\}\}/g;
      let match;
      while ((match = regex.exec(value)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        
        // Check if cursor is within this variable
        if (cursor >= start && cursor <= end) {
          const varName = match[1];
          const env = EnvironmentsModule.getSelectedEnvironment();
          if (env && env.variables) {
            const variable = env.variables.find(v => v.key === varName);
            if (variable && variable.value) {
              showEnvTooltip(e.target, variable.value);
              return;
            }
          }
        }
      }
    });
    
    input.addEventListener('mouseout', hideEnvTooltip);
    input.addEventListener('blur', hideEnvTooltip);
  }

  // Attach autocomplete and tooltip to URL, body
  ['url', 'body'].forEach(id => {
    const input = document.getElementById(id);
    if (input) {
      setupVariableTooltip(input);
      input.addEventListener('input', (e) => {
        const value = e.target.value;
        const cursor = e.target.selectionStart;
        
        // Check if user just typed {{
        if (value.substring(cursor - 2, cursor) === '{{') {
          const env = EnvironmentsModule.getSelectedEnvironment();
          if (env && env.variables) {
            showEnvAutocomplete(e.target, env.variables);
          }
        } else if (!envAutocompleteShown) {
          hideEnvAutocomplete();
        }
      });
      
      input.addEventListener('blur', () => {
        setTimeout(hideEnvAutocomplete, 200);
      });
    }
  });

  // Also attach to header/value inputs when added
  document.addEventListener('input', (e) => {
    const isHeaderOrParam = e.target.classList.contains('header-key') || 
                           e.target.classList.contains('header-value') ||
                           e.target.classList.contains('param-key') || 
                           e.target.classList.contains('param-value');
    
    if (isHeaderOrParam) {
      setupVariableTooltip(e.target);
      
      const value = e.target.value;
      const cursor = e.target.selectionStart;
      
      if (value.substring(cursor - 2, cursor) === '{{') {
        const env = EnvironmentsModule.getSelectedEnvironment();
        if (env && env.variables) {
          showEnvAutocomplete(e.target, env.variables);
        }
      }
    }
  });

  // Add event delegation for dynamically added header/param inputs
  document.addEventListener('focusin', (e) => {
    const isHeaderOrParam = e.target.classList.contains('header-key') || 
                           e.target.classList.contains('header-value') ||
                           e.target.classList.contains('param-key') || 
                           e.target.classList.contains('param-value');
    
    if (isHeaderOrParam) {
      setupVariableTooltip(e.target);
    }
  });

  // Add Environment button - use event delegation
  document.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'addEnvironmentBtn') {
      EnvironmentsModule.createEnvironment();
    }
    // Add Variable button
    if (e.target && e.target.id === 'addEnvVarBtn') {
      const tbody = document.getElementById('envVarsTableBody');
      EnvironmentsModule.addEnvVarRow(tbody, '', '');
    }
    // Save Variables button
    if (e.target && e.target.id === 'saveEnvVarBtn') {
      EnvironmentsModule.saveEnvVariables();
    }
  });

  // Body type - storage for bodies by type
  const bodyStorage = {
    json: '',
    text: '',
    xml: '',
    formdata: ''
  };

  // Body type radio buttons
  document.querySelectorAll('input[name="bodyType"]').forEach(radio => {
    radio.addEventListener('change', (e) => {
      const bodyTextarea = document.getElementById('body');
      const bodyType = e.target.value;
      
      // Save current body to storage before switching
      const currentType = document.querySelector('input[name="bodyType"]:checked').value;
      if (currentType !== 'none' && bodyTextarea.value) {
        bodyStorage[currentType] = bodyTextarea.value;
      }
      
      switch(bodyType) {
        case 'none':
          // Keep body in storage but don't show
          bodyTextarea.value = '';
          bodyTextarea.disabled = true;
          bodyTextarea.placeholder = 'No body';
          break;
        case 'json':
          bodyTextarea.disabled = false;
          // Restore saved body or use default
          if (bodyStorage.json) {
            try {
              const parsed = JSON.parse(bodyStorage.json);
              bodyTextarea.value = JSON.stringify(parsed, null, 2);
            } catch(e) {
              bodyTextarea.value = bodyStorage.json;
            }
          } else {
            bodyTextarea.placeholder = '{\n  "key": "value"\n}';
          }
          break;
        case 'text':
          bodyTextarea.disabled = false;
          bodyTextarea.value = bodyStorage.text || '';
          bodyTextarea.placeholder = 'Enter plain text';
          break;
        case 'xml':
          bodyTextarea.disabled = false;
          bodyTextarea.value = bodyStorage.xml || '';
          bodyTextarea.placeholder = '<?xml version="1.0"?>\n<root>\n  <element></element>\n</root>';
          break;
        case 'formdata':
          bodyTextarea.disabled = false;
          bodyTextarea.value = bodyStorage.formdata || '';
          bodyTextarea.placeholder = 'key1=value1&key2=value2';
          break;
      }
    });
  });
}

// ============================================
// 11. INICIALIZACIÓN
// ============================================
document.addEventListener('DOMContentLoaded', () => {
  initEventListeners();
  SearchModule.init();
  CollectionsModule.init();
  EnvironmentsModule.init();
  TablesModule.renderHeaders();
  TablesModule.renderParams();
});
