import test from 'node:test';
import assert from 'node:assert';
import { generateFlake } from '../src/flakeGenerator.js';

test('Flake Generator - maps packages and language correctly', () => {
  const job = {
    imageName: 'test-image',
    language: 'nodejs',
    languageVersion: '22',
    packages: ['git', 'curl']
  };

  const flake = generateFlake(job);

  assert.ok(flake.includes('description = "Dev Spaces OCI Image - test-image";'));
  assert.ok(flake.includes('pkgs.nodejs_22'));
  assert.ok(flake.includes('pkgs.git'));
  assert.ok(flake.includes('pkgs.curl'));
  assert.ok(flake.includes('pkgs.bash'));
  assert.ok(flake.includes('pkgs.coreutils'));
  assert.ok(flake.includes('dockerTools.buildLayeredImage'));
});

test('Flake Generator - resolves default languages correctly', () => {
  const pythonJob = {
    imageName: 'py-image',
    language: 'python',
    languageVersion: '3.11',
    packages: []
  };

  const pythonFlake = generateFlake(pythonJob);
  assert.ok(pythonFlake.includes('pkgs.python311'));

  const unknownJob = {
    imageName: 'unknown-image',
    language: 'ruby',
    packages: []
  };

  const unknownFlake = generateFlake(unknownJob);
  assert.ok(unknownFlake.includes('pkgs.ruby'));
});
