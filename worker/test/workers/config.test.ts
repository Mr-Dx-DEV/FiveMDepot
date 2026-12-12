import { describe, expect, it } from 'vitest';
import { getConfig, parseConfig } from '../../src/lib/config';
import { ConfigError } from '../../src/lib/errors';

function issuesOf(env: Record<string, unknown>) {
  try {
    parseConfig(env);
  } catch (err) {
    expect(err).toBeInstanceOf(ConfigError);
    return (err as ConfigError).issues;
  }
  throw new Error('expected a ConfigError');
}

describe('parseConfig', () => {
  it('accepts a valid production configuration and normalises the origin', () => {
    expect(parseConfig({ ENVIRONMENT: 'production', LOG_LEVEL: 'info', SITE_ORIGIN: 'https://fivemdepot.com/' })).toEqual({
      environment: 'production',
      logLevel: 'info',
      siteOrigin: 'https://fivemdepot.com',
    });
  });

  it('defaults LOG_LEVEL to info and allows a missing origin outside production', () => {
    expect(parseConfig({ ENVIRONMENT: 'preview', SITE_ORIGIN: '' })).toEqual({
      environment: 'preview',
      logLevel: 'info',
      siteOrigin: undefined,
    });
  });

  it('rejects an unknown environment', () => {
    expect(issuesOf({ ENVIRONMENT: 'staging' }).map((i) => i.key)).toEqual(['ENVIRONMENT']);
  });

  it('rejects a missing environment', () => {
    expect(issuesOf({}).map((i) => i.key)).toContain('ENVIRONMENT');
  });

  it('requires an https origin in production', () => {
    expect(issuesOf({ ENVIRONMENT: 'production' })[0]).toMatchObject({ key: 'SITE_ORIGIN', problem: 'is required in production' });
    expect(issuesOf({ ENVIRONMENT: 'production', SITE_ORIGIN: 'http://fivemdepot.com' })[0]).toMatchObject({ key: 'SITE_ORIGIN', problem: 'must use https in production' });
  });

  it('rejects origins with a path and invalid log levels', () => {
    const keys = issuesOf({ ENVIRONMENT: 'development', SITE_ORIGIN: 'https://x.test/path', LOG_LEVEL: 'verbose' }).map((i) => i.key);
    expect(keys.sort()).toEqual(['LOG_LEVEL', 'SITE_ORIGIN']);
  });

  it('never includes configuration values in error messages', () => {
    const secretLooking = 'https://user:hunter2@evil.test/x';
    try {
      parseConfig({ ENVIRONMENT: 'production', SITE_ORIGIN: secretLooking });
      throw new Error('expected a ConfigError');
    } catch (err) {
      expect(String((err as Error).message)).not.toContain('hunter2');
      expect(JSON.stringify((err as ConfigError).issues)).not.toContain('hunter2');
    }
  });

  it('caches per env object', () => {
    const env = { ENVIRONMENT: 'development' };
    expect(getConfig(env)).toBe(getConfig(env));
  });
});
