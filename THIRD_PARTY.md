# Third-party software

This repo bundles no fonts, images or models from others. The scripts install these npm packages (`skills/help-center/package.json`):

| Package    | Used for                           | Licence    | Source                                  | How                                                           |
| ---------- | ---------------------------------- | ---------- | --------------------------------------- | ------------------------------------------------------------- |
| marked     | Markdown to HTML and Portable Text | MIT        | https://github.com/markedjs/marked      | npm, installed by you                                         |
| yaml       | article front matter               | ISC        | https://github.com/eemeli/yaml          | npm, installed by you                                         |
| playwright | screenshots, Open Graph crops      | Apache-2.0 | https://github.com/microsoft/playwright | npm; Chromium downloaded by `npx playwright install chromium` |

The example screenshots in `examples/` and `docs/` are of the mock app in `examples/acme-bookings/mock-app/`, made for this repo (MIT). Every name, ticket and number in the example is invented.

Sanity is a trademark of Sanity AS; this project isn't affiliated with Sanity.
