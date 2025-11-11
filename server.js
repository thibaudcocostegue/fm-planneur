// server.js
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5174;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const DATA_DIR = process.env.DATA_DIR || __dirname;
const DATA_FILE = path.join(DATA_DIR, 'data.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Charger l'état (si fichier présent), sinon état par défaut
app.get('/api/load', (req, res) => {
  if (!fs.existsSync(DATA_FILE)) {
    return res.json(defaultState());
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const data = JSON.parse(raw);
    return res.json(data);
  } catch (e) {
    console.error('Erreur lecture data.json:', e);
    return res.status(500).json({ error: 'Erreur lecture fichier' });
  }
});

// Sauvegarder l'état courant
app.post('/api/save', (req, res) => {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(req.body, null, 2), 'utf-8');
    return res.json({ ok: true });
  } catch (e) {
    console.error('Erreur écriture data.json:', e);
    return res.status(500).json({ error: 'Erreur écriture fichier' });
  }
});

app.listen(PORT, () => {
  console.log(`FM_Planner en écoute sur http://localhost:${PORT}`);
});

function defaultState() {
  return {
    meta: {
      projectName: "FM_Planner",
      description: "outil permettant de planifier ses save FM",
      version: 1
    },
    players: [], // {id, name, salary}
    groups: [],  // {id, name, playerOrder: [playerId,...]}
    lineup: {
      GK: [null],             // 1 gardien
      DF: [null, null, null, null, null], // 5 défenseurs
      DM: [null, null, null, null, null], // 5 milieux défensifs
      CM: [null, null, null, null, null], // 5 milieux
      AM: [null, null, null, null, null], // 5 milieux offensifs
      ST: [null, null, null]  // 3 buteurs
    }
  };
}
