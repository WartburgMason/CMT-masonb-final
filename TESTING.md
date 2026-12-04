# Running AutoCare Jest Tests

## Requirements

- Node.js 18 or newer
- npm

## Install dependencies

Open a terminal in the project root (the folder containing this `package.json`) and run:

```bash
npm install
```

The project includes both `jest` and `jest-environment-jsdom` as development dependencies. Jest is configured to use the jsdom environment because the frontend tests use browser APIs such as `document`, `window`, and `localStorage`. The configuration is in `package.json` under `jest.testEnvironment`.

## Run the tests

```bash
npm test
```

To run Jest in watch mode while editing:

```bash
npm run test:watch
```

## Test file

The current test suite is `__tests__/cmt.test.js`. It loads the application's actual `script.js` in a jsdom environment and tests maintenance-history filtering, including:

- Displaying all records when filters are blank.
- Filtering by vehicle and maintenance category.
- Inclusive start-date and end-date filtering.
- Combining vehicle, category, and date filters.
- Clearing all filters.
- Showing the no-matching-records message.
- Sorting records newest first.
- Populating the vehicle filter and preserving or resetting its selection.

The tests use sample data and clear the jsdom localStorage before each test setup. They do not modify your real browser's AutoCare data or the PostgreSQL database.

## If Jest still reports that jsdom is missing

Run this from the project root:

```bash
npm install --save-dev jest@^29.7.0 jest-environment-jsdom@^29.7.0
```

Then run `npm test` again.
