const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const profiles = require('../scripts/profiles');

function tempBase() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'mix-profiles-'));
}

test('profiles: default profile keeps legacy paths and partition', () => {
  const base = tempBase();
  const cfg = profiles.load(base);
  assert.equal(cfg.active, 'default');
  assert.equal(cfg.profiles.length, 1);
  assert.deepEqual(profiles.pathsFor(base, 'default'), {
    userData: base,
    featuresData: path.join(base, 'userdata'),
  });
  assert.equal(profiles.partitionFor('default'), 'persist:mix-main');
  fs.rmSync(base, { recursive: true, force: true });
});

test('profiles: create, persist, switch and rename', () => {
  const base = tempBase();
  const { cfg, profile } = profiles.createProfile(profiles.load(base), 'Работа');
  profiles.save(base, cfg);

  const loaded = profiles.load(base);
  assert.equal(loaded.profiles.length, 2);
  assert.ok(loaded.profiles.some((p) => p.id === profile.id && p.name === 'Работа'));

  const switched = profiles.save(base, { ...loaded, active: profile.id });
  assert.equal(switched.active, profile.id);
  assert.equal(profiles.load(base).active, profile.id);

  const renamed = profiles.renameProfile(profiles.load(base), profile.id, 'Офис');
  assert.equal(renamed.profiles.find((p) => p.id === profile.id).name, 'Офис');

  const paths = profiles.pathsFor(base, profile.id);
  assert.ok(paths.userData.includes(path.join('profiles', profile.id)));
  assert.equal(profiles.partitionFor(profile.id), 'persist:mix-' + profile.id);
  fs.rmSync(base, { recursive: true, force: true });
});

test('profiles: cannot delete default or active profile', () => {
  const base = tempBase();
  let { cfg, profile } = profiles.createProfile(profiles.load(base), 'A');
  cfg = profiles.save(base, { ...cfg, active: profile.id });

  assert.equal(profiles.deleteProfile(cfg, 'default').profiles.length, 2);
  assert.equal(profiles.deleteProfile(cfg, profile.id).profiles.length, 2);

  cfg = profiles.save(base, { ...cfg, active: 'default' });
  assert.equal(profiles.deleteProfile(cfg, profile.id).profiles.length, 1);
  fs.rmSync(base, { recursive: true, force: true });
});

test('profiles: malformed config is sanitized', () => {
  const base = tempBase();
  fs.mkdirSync(base, { recursive: true });
  fs.writeFileSync(path.join(base, 'profiles.json'), JSON.stringify({
    active: 'nope',
    profiles: [
      { id: 'bad id!', name: 'X' },
      { id: 'ok-1', name: '  ', color: 'red' },
      { id: 'ok-1', name: 'Duplicate' },
      null,
    ],
  }));
  const cfg = profiles.load(base);
  assert.equal(cfg.active, 'default');
  assert.ok(cfg.profiles.some((p) => p.id === 'default'));
  assert.equal(cfg.profiles.filter((p) => p.id === 'ok-1').length, 1);
  assert.ok(cfg.profiles.every((p) => /^[a-zA-Z0-9_-]{1,40}$/.test(p.id)));
  assert.ok(cfg.profiles.every((p) => /^#[0-9a-f]{6}$/i.test(p.color)));
  fs.rmSync(base, { recursive: true, force: true });
});
