const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

test('compose provides a replica-set MongoDB connection to the backend', () => {
  const compose = readFileSync(path.join(__dirname, '../../docker-compose.yml'), 'utf8');
  assert.match(compose, /image:\s*mongo:7/);
  assert.match(compose, /--replSet/);
  assert.match(compose, /MONGODB_URI:\s*mongodb:\/\/mongo:27017\/[^\s]+\?replicaSet=rs0/);
});
