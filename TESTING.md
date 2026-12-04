# Running AutoCare Jest Tests

## Requirements

- Node.js and npm
- The project dependencies listed in `package.json`

## Install dependencies

Open a terminal in the folder containing `package.json` and run:

```bash
npm install
```

## Run the tests

```bash
npm test
```

To run Jest in watch mode while editing:

```bash
npm run test:watch
```

## Maintenance filter coverage

`__tests__/maintenanceFilters.test.js` verifies:

- All records display when filters are blank.
- Filtering by vehicle.
- Filtering by maintenance category.
- Inclusive start-date and end-date filtering.
- Combining vehicle, category, and date filters.
- Clearing all filters.
- The no-matching-records message.
- Newest-first date sorting.
- Vehicle filter option population and selection preservation.
- Resetting a selected vehicle filter when that vehicle is removed.

The tests load the application's actual `script.js` in a jsdom environment and use sample vehicle and maintenance data. They do not modify the browser's real AutoCare localStorage data.
