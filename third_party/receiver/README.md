# Receiver dependency licenses

What the desktop receiver bundles, from `receiver/package.json` and `receiver/pnpm-lock.yaml` (exact versions
and integrity hashes there). Each package's license files are copied to `third_party/licenses/receiver/`;
`node tools/licenses.ts` in receiver/ writes this table, the copies and the text the app shows.
Electron and Chromium's licenses ship beside the app in each package.

| Package | Version | License |
|---|---|---|
| @peculiar/asn1-asym-key | 3.1.0 | MIT |
| @peculiar/asn1-cms | 3.1.0 | MIT |
| @peculiar/asn1-csr | 3.1.0 | MIT |
| @peculiar/asn1-ecc | 3.1.0 | MIT |
| @peculiar/asn1-pfx | 3.1.0 | MIT |
| @peculiar/asn1-pkcs8 | 3.1.0 | MIT |
| @peculiar/asn1-pkcs9 | 3.1.0 | MIT |
| @peculiar/asn1-rsa | 3.1.0 | MIT |
| @peculiar/asn1-x509 | 3.1.0 | MIT |
| @peculiar/asn1-x509-attr | 3.1.0 | MIT |
| @peculiar/asn1-x509-post-quantum | 3.1.0 | MIT |
| @peculiar/utils | 4.1.1 | MIT |
| @peculiar/x509 | 3.1.0 | MIT |
| ansi-regex | 5.0.1 | MIT |
| ansi-styles | 4.3.0 | MIT |
| camelcase | 5.3.1 | MIT |
| cliui | 6.0.0 | ISC |
| color-convert | 2.0.1 | MIT |
| color-name | 1.1.4 | MIT |
| decamelize | 1.2.0 | MIT |
| dijkstrajs | 1.0.3 | MIT |
| emoji-regex | 8.0.0 | MIT |
| find-up | 4.1.0 | MIT |
| get-caller-file | 2.0.5 | ISC |
| is-fullwidth-code-point | 3.0.0 | MIT |
| locate-path | 5.0.0 | MIT |
| p-limit | 2.3.0 | MIT |
| p-locate | 4.1.0 | MIT |
| p-try | 2.2.0 | MIT |
| path-exists | 4.0.0 | MIT |
| pngjs | 5.0.0 | MIT |
| qrcode | 1.5.4 | MIT |
| reflect-metadata | 0.2.2 | Apache-2.0 |
| require-directory | 2.1.1 | MIT |
| require-main-filename | 2.0.0 | ISC |
| set-blocking | 2.0.0 | ISC |
| string-width | 4.2.3 | MIT |
| strip-ansi | 6.0.1 | MIT |
| tslib | 1.14.1 | 0BSD |
| tsyringe | 4.10.0 | MIT |
| which-module | 2.0.1 | ISC |
| wrap-ansi | 6.2.0 | MIT |
| y18n | 4.0.3 | ISC |
| yargs | 15.4.1 | MIT |
| yargs-parser | 18.1.3 | ISC |
