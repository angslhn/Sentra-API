/**
 * Aturan commit Sentra.
 *
 * Daftar `scope-enum` di bawah WAJIB sama persis dengan tabel scope di
 * `COMMIT_CONVENTION.md`. Menambah scope berarti mengubah dua tempat:
 * berkas ini dan tabel tersebut.
 */
const config = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Tipe mengikuti COMMIT_CONVENTION.md, bukan default conventional.
    'type-enum': [2, 'always', ['feat', 'fix', 'refactor', 'chore', 'docs', 'test', 'release']],

    // Scope wajib: format `<tipe>(<scope>): <deskripsi>`.
    'scope-empty': [2, 'never'],

    'scope-enum': [
      2,
      'always',
      [
        // Layer / infrastruktur
        'route',
        'controller',
        'service',
        'query',
        'validator',
        'input',
        'job',
        'ws',
        'middleware',
        'lib',
        'utils',
        'helper',
        'type',
        'config',
        'database',
        'docs',
        'deps',

        // Domain bisnis Sentra
        'auth',
        'user',
        'device',
        'zone',
        'telemetry',
        'command',

        // Dokumentasi per berkas
        'readme',
        'soul',
        'agents',
        'structure',
        'skill',
        'code-review',
        'commit-convention',
        'prd',
        'authorization',
      ],
    ],

    // Deskripsi ditulis bebas (bahasa Indonesia), bukan diawali huruf kapital
    // atau diakhiri titik.
    'subject-case': [0],
    'subject-full-stop': [0],

    'header-max-length': [2, 'always', 150],
  },
};

export default config;
