import test from 'node:test';
import assert from 'node:assert';
import { validateJob } from '../src/validator.js';

test('Validator - valid job passes', () => {
  const validJob = {
    jobId: '123',
    imageName: 'workspace-node',
    language: 'nodejs',
    languageVersion: '22',
    packages: ['git', 'curl', 'python3']
  };

  assert.equal(validateJob(validJob), true);
});

test('Validator - missing jobId throws', () => {
  const invalidJob = {
    imageName: 'workspace-node',
    language: 'nodejs',
    packages: ['git']
  };

  assert.throws(() => {
    validateJob(invalidJob);
  }, /"jobId" field is required/);
});

test('Validator - empty imageName throws', () => {
  const invalidJob = {
    jobId: '123',
    imageName: '',
    language: 'nodejs',
    packages: ['git']
  };

  assert.throws(() => {
    validateJob(invalidJob);
  }, /"imageName" field is required/);
});

test('Validator - missing language throws', () => {
  const invalidJob = {
    jobId: '123',
    imageName: 'workspace-node',
    packages: ['git']
  };

  assert.throws(() => {
    validateJob(invalidJob);
  }, /"language" field is required/);
});

test('Validator - non-array packages throws', () => {
  const invalidJob = {
    jobId: '123',
    imageName: 'workspace-node',
    language: 'nodejs',
    packages: 'git'
  };

  assert.throws(() => {
    validateJob(invalidJob);
  }, /"packages" field is required and must be an array/);
});

test('Validator - non-string package items throw', () => {
  const invalidJob = {
    jobId: '123',
    imageName: 'workspace-node',
    language: 'nodejs',
    packages: ['git', 123]
  };

  assert.throws(() => {
    validateJob(invalidJob);
  }, /package at index 1 must be a non-empty string/);
});
