const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const applicationScript = fs.readFileSync(
    path.join(__dirname, '..', 'script.js'),
    'utf8'
);

function createAppContext() {
    document.body.innerHTML = `
        <select id="filterVehicle"><option value="">All vehicles</option></select>
        <select id="filterCategory">
            <option value="">All categories</option>
            <option value="Oil Change">Oil Change</option>
            <option value="Brakes">Brakes</option>
            <option value="Tires">Tires</option>
        </select>
        <input id="filterDateFrom" type="date">
        <input id="filterDateTo" type="date">
        <button id="clearMaintenanceFilters" type="button">Clear Filters</button>
        <table><tbody id="maintenanceTableBody"></tbody></table>
        <p id="emptyMaintenance" style="display:none"></p>
    `;

    localStorage.clear();

    const context = vm.createContext({
        window,
        document,
        localStorage,
        console
    });

    vm.runInContext(applicationScript, context, {
        filename: 'script.js'
    });

    vm.runInContext(`
        vehicles = [
            { id: 101, year: 2020, make: 'Honda', model: 'Civic', mileage: 45000 },
            { id: 202, year: 2018, make: 'Ford', model: 'Escape', mileage: 62000 }
        ];

        maintenanceRecords = [
            {
                id: 1, vehicleID: 101, vehicleName: '2020 Honda Civic',
                category: 'Oil Change', description: 'Synthetic oil change',
                date: '2026-10-01', mileage: 43000, cost: 55
            },
            {
                id: 2, vehicleID: 202, vehicleName: '2018 Ford Escape',
                category: 'Brakes', description: 'Replace front brake pads',
                date: '2026-11-15', mileage: 61000, cost: 320
            },
            {
                id: 3, vehicleID: 101, vehicleName: '2020 Honda Civic',
                category: 'Tires', description: 'Rotate tires',
                date: '2026-11-15', mileage: 44000, cost: 30
            },
            {
                id: 4, vehicleID: 101, vehicleName: '2020 Honda Civic',
                category: 'Oil Change', description: 'Oil and filter change',
                date: '2026-12-01', mileage: 45000, cost: 65
            }
        ];

        initializeMaintenanceFilters();
        displayMaintenanceRecords();
    `, context);

    return context;
}

function displayedRecordDescriptions() {
    return [...document.querySelectorAll('#maintenanceTableBody tr')]
        .map(row => row.cells[2].textContent);
}

describe('AutoCare maintenance history filters', () => {
    let context;

    beforeEach(() => {
        context = createAppContext();
    });

    test('shows all maintenance records when no filters are selected', () => {
        expect(displayedRecordDescriptions()).toEqual([
            'Oil and filter change',
            'Replace front brake pads',
            'Rotate tires',
            'Synthetic oil change'
        ]);
    });

    test('filters records by vehicle', () => {
        document.getElementById('filterVehicle').value = '202';
        vm.runInContext('displayMaintenanceRecords()', context);

        expect(displayedRecordDescriptions()).toEqual([
            'Replace front brake pads'
        ]);
    });

    test('filters records by maintenance category', () => {
        document.getElementById('filterCategory').value = 'Oil Change';
        vm.runInContext('displayMaintenanceRecords()', context);

        expect(displayedRecordDescriptions()).toEqual([
            'Oil and filter change',
            'Synthetic oil change'
        ]);
    });

    test('filters records from the selected starting date, including that date', () => {
        document.getElementById('filterDateFrom').value = '2026-11-15';
        vm.runInContext('displayMaintenanceRecords()', context);

        expect(displayedRecordDescriptions()).toEqual([
            'Oil and filter change',
            'Replace front brake pads',
            'Rotate tires'
        ]);
    });

    test('filters records through the selected ending date, including that date', () => {
        document.getElementById('filterDateTo').value = '2026-11-15';
        vm.runInContext('displayMaintenanceRecords()', context);

        expect(displayedRecordDescriptions()).toEqual([
            'Replace front brake pads',
            'Rotate tires',
            'Synthetic oil change'
        ]);
    });

    test('combines vehicle, category, and date filters', () => {
        document.getElementById('filterVehicle').value = '101';
        document.getElementById('filterCategory').value = 'Oil Change';
        document.getElementById('filterDateFrom').value = '2026-11-01';
        document.getElementById('filterDateTo').value = '2026-12-01';
        vm.runInContext('displayMaintenanceRecords()', context);

        expect(displayedRecordDescriptions()).toEqual([
            'Oil and filter change'
        ]);
    });

    test('clears all selected filters and restores every record', () => {
        document.getElementById('filterVehicle').value = '202';
        document.getElementById('filterCategory').value = 'Brakes';
        document.getElementById('filterDateFrom').value = '2026-11-01';
        document.getElementById('filterDateTo').value = '2026-11-30';
        vm.runInContext('displayMaintenanceRecords()', context);

        document.getElementById('clearMaintenanceFilters').click();

        expect(document.getElementById('filterVehicle').value).toBe('');
        expect(document.getElementById('filterCategory').value).toBe('');
        expect(document.getElementById('filterDateFrom').value).toBe('');
        expect(document.getElementById('filterDateTo').value).toBe('');
        expect(displayedRecordDescriptions()).toHaveLength(4);
    });

    test('shows the no-match message when filters exclude every record', () => {
        document.getElementById('filterCategory').value = 'Brakes';
        document.getElementById('filterDateFrom').value = '2026-12-01';
        vm.runInContext('displayMaintenanceRecords()', context);

        const emptyMessage = document.getElementById('emptyMaintenance');
        expect(displayedRecordDescriptions()).toHaveLength(0);
        expect(emptyMessage.style.display).toBe('block');
        expect(emptyMessage.textContent).toBe(
            'No maintenance records match the selected filters.'
        );
    });

    test('sorts matching records by date with newest first', () => {
        document.getElementById('filterVehicle').value = '101';
        vm.runInContext('displayMaintenanceRecords()', context);

        expect(displayedRecordDescriptions()).toEqual([
            'Oil and filter change',
            'Rotate tires',
            'Synthetic oil change'
        ]);
    });

    test('populates the vehicle filter and preserves a valid selection', () => {
        const vehicleFilter = document.getElementById('filterVehicle');
        vehicleFilter.value = '202';
        vm.runInContext('populateMaintenanceFilterVehicles()', context);

        expect(vehicleFilter.value).toBe('202');
        expect([...vehicleFilter.options].map(option => option.textContent)).toEqual([
            'All vehicles',
            '2020 Honda Civic',
            '2018 Ford Escape'
        ]);
    });

    test('resets the vehicle filter if the selected vehicle is no longer available', () => {
        const vehicleFilter = document.getElementById('filterVehicle');
        vehicleFilter.value = '202';
        vm.runInContext('vehicles = vehicles.filter(vehicle => vehicle.id !== 202); populateMaintenanceFilterVehicles()', context);

        expect(vehicleFilter.value).toBe('');
        expect([...vehicleFilter.options]).toHaveLength(2);
    });
});
