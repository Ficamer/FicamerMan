const express = require('express');
const fetch = require('node-fetch');
const path = require('path');
const fs = require('fs');
const dataFile = path.join(__dirname, 'data', 'collections.json');
const envFile = path.join(__dirname, 'data', 'environments.json');

// Ensure data file exists
if (!fs.existsSync(path.dirname(dataFile))) {
  fs.mkdirSync(path.dirname(dataFile), { recursive: true });
}
if (!fs.existsSync(dataFile)) {
  fs.writeFileSync(dataFile, JSON.stringify({}), 'utf8');
}
if (!fs.existsSync(envFile)) {
  fs.writeFileSync(envFile, JSON.stringify([]), 'utf8');
}

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/request', async (req, res) => {
  const { url, method = 'GET', headers = {}, body } = req.body;
  try {
    const response = await fetch(url, {
      method,
      headers,
      body: method !== 'GET' && method !== 'HEAD' ? body : undefined,
    });
    const respBody = await response.text();
    const respHeaders = {};
    response.headers.forEach((value, key) => {
      respHeaders[key] = value;
    });
    res.json({
      status: response.status,
      statusText: response.statusText,
      headers: respHeaders,
      body: respBody,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ---------- Environment management ----------
// GET all environments
app.get('/api/environments', (req, res) => {
  try {
    const data = JSON.parse(fs.readFileSync(envFile, 'utf8'));
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST create new environment
app.post('/api/environments', (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Environment name required' });
  try {
    const data = JSON.parse(fs.readFileSync(envFile, 'utf8'));
    if (data.find(e => e.name === name)) {
      return res.status(400).json({ error: 'Environment already exists' });
    }
    data.push({ name, variables: [] });
    fs.writeFileSync(envFile, JSON.stringify(data, null, 2), 'utf8');
    res.json({ message: 'Environment created' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// PUT update environment
app.put('/api/environments/:name', (req, res) => {
  const { name } = req.params;
  const { variables } = req.body;
  try {
    const data = JSON.parse(fs.readFileSync(envFile, 'utf8'));
    const idx = data.findIndex(e => e.name === name);
    if (idx === -1) return res.status(404).json({ error: 'Environment not found' });
    data[idx].variables = variables || [];
    fs.writeFileSync(envFile, JSON.stringify(data, null, 2), 'utf8');
    res.json({ message: 'Environment updated' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE environment
app.delete('/api/environments/:name', (req, res) => {
  const { name } = req.params;
  try {
    const data = JSON.parse(fs.readFileSync(envFile, 'utf8'));
    const newData = data.filter(e => e.name !== name);
    fs.writeFileSync(envFile, JSON.stringify(newData, null, 2), 'utf8');
    res.json({ message: 'Environment deleted' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// ---------- Collection management ----------
// GET all collections
app.get('/api/collections', (req, res) => {
  try {
    const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    res.json(Object.keys(data));
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST create a new collection (expects { name })
app.post('/api/collections', (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Collection name required' });
  try {
    const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    if (data[name]) return res.status(400).json({ error: 'Collection already exists' });
    data[name] = [];
    fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), 'utf8');
    res.json({ message: 'Collection created' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// GET endpoints of a collection
app.get('/api/collections/:name/endpoints', (req, res) => {
  const { name } = req.params;
  try {
    const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    if (!data[name]) return res.status(404).json({ error: 'Collection not found' });
    res.json(data[name]);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// POST add endpoint to collection (expects same payload as request)
app.post('/api/collections/:name/endpoints', (req, res) => {
  const { name } = req.params;
  const endpoint = req.body; // {url, method, headers, body}
  if (!endpoint || !endpoint.url) return res.status(400).json({ error: 'Invalid endpoint payload' });
  try {
    const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    if (!data[name]) return res.status(404).json({ error: 'Collection not found' });
    data[name].push(endpoint);
    fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), 'utf8');
    res.json({ message: 'Endpoint saved' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE specific endpoint from a collection by index
app.delete('/api/collections/:name/endpoints/:idx', (req, res) => {
  const { name, idx } = req.params;
  const index = parseInt(idx, 10);
  if (isNaN(index)) return res.status(400).json({ error: ' Invalid endpoint index' });
  try {
    const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    if (!data[name]) return res.status(404).json({ error: 'Collection not found' });
    if (index < 0 || index >= data[name].length) {
      return res.status(404).json({ error: 'Endpoint not found' });
    }
    data[name].splice(index, 1);
    fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), 'utf8');
    res.json({ message: 'Endpoint deleted' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE a collection and its endpoints
app.delete('/api/collections/:name', (req, res) => {
  const { name } = req.params;
  try {
    const data = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
    if (!data[name]) return res.status(404).json({ error: 'Collection not found' });
    delete data[name];
    fs.writeFileSync(dataFile, JSON.stringify(data, null, 2), 'utf8');
    res.json({ message: 'Collection deleted' });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
