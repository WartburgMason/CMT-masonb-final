/*
 * Vehicle Maintenance Tracker
 * ------------------------------------------------------------
 * Main sections:
 *  1. Application state and DOM helpers
 *  2. Initialization and event listeners
 *  3. Vehicle management
 *  4. Maintenance record management
 *  5. Cost tracking
 *  6. Validation helpers
 */

// ============================================================
// 1. APPLICATION STATE AND DOM HELPERS
// ============================================================

const STORAGE_KEYS = {
    vehicles: "autocare_vehicles",
    completedRecords: "autocare_maintenance_records",
    scheduledTasks: "autocare_scheduled_maintenance"
};

const DEFAULT_VEHICLES = [{
    id: 1796145869849,
    make: "Toyota",
    model: "Camry",
    year: 1999,
    mileage: 32413423
}];

const DEFAULT_MAINTENANCE_RECORDS = [{
    id: 1796145894500,
    vehicleID: 1796145869849,
    vehicleName: "1999 Toyota Camry",
    category: "Oil Change",
    description: "Oil Change",
    date: "2026-11-17",
    mileage: 3938,
    cost: 32
}];

function loadStoredArray(key, fallback = []) {
    try {
        const stored = localStorage.getItem(key);
        if (stored !== null) return JSON.parse(stored);
    } catch (error) {
        console.warn(`Could not load ${key} from localStorage.`, error);
    }
    return [...fallback];
}

// Guest data uses separate browser-only keys and is never sent to the API.
const GUEST_STORAGE_KEYS = {
    vehicles: "autocare_guest_vehicles",
    completedRecords: "autocare_guest_maintenance_records",
    scheduledTasks: "autocare_guest_scheduled_maintenance"
};

const hadLocalData = Object.values(STORAGE_KEYS).some(key => localStorage.getItem(key) !== null);
let isGuestMode = false;
let vehicles = loadStoredArray(STORAGE_KEYS.vehicles, DEFAULT_VEHICLES);
let maintenanceRecords = loadStoredArray(
    STORAGE_KEYS.completedRecords,
    DEFAULT_MAINTENANCE_RECORDS
);
let scheduledMaintenance = loadStoredArray(STORAGE_KEYS.scheduledTasks, []);

function loadGuestData() {
    vehicles = loadStoredArray(GUEST_STORAGE_KEYS.vehicles, []);
    maintenanceRecords = loadStoredArray(GUEST_STORAGE_KEYS.completedRecords, []);
    scheduledMaintenance = loadStoredArray(GUEST_STORAGE_KEYS.scheduledTasks, []);
}

function showGuestModeNotice() {
    if (getElement("guestModeNotice")) return;
    const notice = document.createElement("div");
    notice.id = "guestModeNotice";
    notice.className = "guest-mode-notice";
    notice.innerHTML = '<span><strong>Guest Mode:</strong> Your data is saved only in this browser and is not sent to an account or database.</span><a href="account.html">Create an account / Sign in</a>';
    document.body.prepend(notice);
}

/**
 * Get an element by its ID.
 * Keeping DOM lookups in one helper makes the code easier to maintain.
 */
function getElement(id) {
    return document.getElementById(id);
}

/**
 * Return today's date in YYYY-MM-DD format using local time.
 */
function getTodayDate() {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

/**
 * Format a number as US currency.
 */
function formatCurrency(amount) {
    return Number(amount).toLocaleString("en-US", {
        style: "currency",
        currency: "USD"
    });
}


// ============================================================
// 2. APPLICATION INITIALIZATION AND EVENT LISTENERS
// ============================================================

/**
 * Set up the application after the HTML has loaded.
 * This is the only DOMContentLoaded listener in the file.
 */
async function initializeApp() {
    const guestRequested = new URLSearchParams(window.location.search).get("guest") === "1";

    // The dashboard defaults to guest mode. Only a successful login or
    // registration explicitly switches the current browser tab to account mode.
    if (guestRequested || sessionStorage.getItem("autocare_app_mode") !== "account") {
        sessionStorage.setItem("autocare_app_mode", "guest");
        sessionStorage.setItem("autocare_guest_mode", "true");
    }

    isGuestMode = sessionStorage.getItem("autocare_app_mode") !== "account";

    if (isGuestMode) {
        // Guest mode intentionally skips every authentication/data API request.
        loadGuestData();
        showGuestModeNotice();
    } else {
        try {
            const account = await window.apiRequest("/auth/me");
            if (!account.authenticated) {
                window.location.href = "account.html";
                return;
            }

            let remote = await window.apiRequest("/data");
            const remoteIsEmpty = !remote.vehicles.length && !remote.maintenanceRecords.length && !remote.scheduledMaintenance.length;
            if (remoteIsEmpty && hadLocalData) {
                await window.apiRequest("/data/snapshot", {
                    method: "PUT",
                    body: JSON.stringify({ vehicles, maintenanceRecords, scheduledMaintenance })
                });
                Object.values(STORAGE_KEYS).forEach(key => localStorage.removeItem(key));
                remote = await window.apiRequest("/data");
            }
            vehicles = remote.vehicles;
            maintenanceRecords = remote.maintenanceRecords;
            scheduledMaintenance = remote.scheduledMaintenance;
        } catch (error) {
            if (error.status === 401 || error.message === "Please sign in.") {
                window.location.href = "account.html";
                return;
            }
            alert(`Unable to load your AutoCare data: ${error.message}`);
            return;
        }
    }

    initializeVehicleEvents();
    initializeMaintenanceEvents();
    initializeScheduledMaintenanceEvents();

    displayVehicles();
    populateVehicleDropdown();
    initializeMaintenanceFilters();
    displayMaintenanceRecords();
    updateCostDisplays();
    refreshMaintenanceBoards();
}

/**
 * Register vehicle form and button events.
 */
function initializeVehicleEvents() {
    const vehicleForm = getElement("vehicleForm");
    const showFormButton = getElement("showVehicleForm");
    const cancelFormButton = getElement("cancelVehicleForm");

    showFormButton?.addEventListener("click", showVehicleForm);
    cancelFormButton?.addEventListener("click", resetVehicleForm);

    vehicleForm?.addEventListener("submit", handleVehicleFormSubmit);
}

/**
 * Register maintenance form and button events.
 */
function initializeMaintenanceEvents() {
    const maintenanceForm = getElement("maintenanceForm");
    ensureMaintenanceRecordIDField();
    const showFormButton = getElement("showMaintenanceForm");
    const cancelFormButton = getElement("cancelMaintenanceForm");

    showFormButton?.addEventListener("click", showMaintenanceForm);
    cancelFormButton?.addEventListener("click", resetMaintenanceForm);

    maintenanceForm?.addEventListener("submit", handleMaintenanceFormSubmit);
}


// ============================================================
// 3. VEHICLE MANAGEMENT
// ============================================================

/**
 * Show the vehicle form in add mode.
 */
function showVehicleForm() {
    resetVehicleFormFields();

    const container = getElement("vehicleFormContainer");
    if (container) {
        container.style.display = "block";
    }
}

/**
 * Reset the vehicle form fields and return it to add mode.
 */
function resetVehicleFormFields() {
    const form = getElement("vehicleForm");
    form?.reset();

    const idInput = getElement("vehicleID");
    if (idInput) {
        idInput.value = "";
    }

    const title = getElement("vehicleFormTitle");
    if (title) {
        title.textContent = "Add Vehicle";
    }

    const submitButton = getElement("vehicleSubmitButton");
    if (submitButton) {
        submitButton.textContent = "Add Vehicle";
    }

    clearVehicleErrors();
}

/**
 * Reset and hide the vehicle form.
 */
function resetVehicleForm() {
    resetVehicleFormFields();

    const container = getElement("vehicleFormContainer");
    if (container) {
        container.style.display = "none";
    }
}

/**
 * Read vehicle form values and validate them before saving.
 */
function handleVehicleFormSubmit(event) {
    event.preventDefault();
    clearVehicleErrors();

    const id = getElement("vehicleID")?.value.trim() || "";
    const make = getElement("vehicleMake")?.value.trim() || "";
    const model = getElement("vehicleModel")?.value.trim() || "";
    const yearValue = getElement("vehicleYear")?.value.trim() || "";
    const mileageValue = getElement("vehicleMileage")?.value.trim() || "";

    const year = Number(yearValue);
    const mileage = Number(mileageValue);

    if (!validateVehicle(make, model, yearValue, year, mileageValue, mileage)) {
        return;
    }

    const vehicleData = { make, model, year, mileage };

    if (id) {
        updateVehicle(Number(id), vehicleData);
    } else {
        addVehicle(vehicleData);
    }

    resetVehicleForm();
    updateVehicleDisplays();
}

/**
 * Validate all vehicle fields.
 * Returns true only when every field is valid.
 */
function validateVehicle(make, model, yearValue, year, mileageValue, mileage) {
    let isValid = true;
    const maximumYear = new Date().getFullYear() + 1;

    if (!make) {
        showVehicleError("makeError", "Make is required.");
        isValid = false;
    }

    if (!model) {
        showVehicleError("modelError", "Model is required.");
        isValid = false;
    }

    if (
        !yearValue ||
        !Number.isInteger(year) ||
        year < 1886 ||
        year > maximumYear
    ) {
        showVehicleError("yearError", "Enter a valid vehicle year.");
        isValid = false;
    }

    if (
        !mileageValue ||
        !Number.isInteger(mileage) ||
        mileage < 0
    ) {
        showVehicleError(
            "mileageError",
            "Mileage must be a non-negative integer."
        );
        isValid = false;
    }

    return isValid;
}

/**
 * Add a vehicle to the application.
 */
function addVehicle(vehicleData) {
    const vehicle = {
        id: Date.now(),
        make: vehicleData.make,
        model: vehicleData.model,
        year: vehicleData.year,
        mileage: vehicleData.mileage
    };

    vehicles.push(vehicle);
    saveApplicationData();
    return vehicle;
}

/**
 * Update an existing vehicle.
 */
function updateVehicle(vehicleID, vehicleData) {
    const vehicle = vehicles.find(item => item.id === vehicleID);

    if (!vehicle) {
        return false;
    }

    Object.assign(vehicle, vehicleData);
    saveApplicationData();
    refreshMaintenanceBoards();
    return true;
}

/**
 * Load a vehicle's information into the form for editing.
 */
function editVehicle(id) {
    const vehicle = vehicles.find(item => item.id === id);

    if (!vehicle) {
        return;
    }

    getElement("vehicleID").value = vehicle.id;
    getElement("vehicleMake").value = vehicle.make;
    getElement("vehicleModel").value = vehicle.model;
    getElement("vehicleYear").value = vehicle.year;
    getElement("vehicleMileage").value = vehicle.mileage;

    getElement("vehicleFormTitle").textContent = "Edit Vehicle";
    getElement("vehicleSubmitButton").textContent = "Save Changes";
    getElement("vehicleFormContainer").style.display = "block";

    getElement("vehicleFormContainer").scrollIntoView?.({
        behavior: "smooth",
        block: "start"
    });
}

/**
 * Delete a vehicle and refresh related displays.
 */
function deleteVehicle(vehicleID) {
    const originalLength = vehicles.length;
    vehicles = vehicles.filter(vehicle => vehicle.id !== vehicleID);

    if (vehicles.length === originalLength) {
        return;
    }

    // Remove all dependent records before saving the new account snapshot.
    scheduledMaintenance = scheduledMaintenance.filter(task => task.vehicleID !== vehicleID);
    maintenanceRecords = maintenanceRecords.filter(record => record.vehicleID !== vehicleID);
    saveApplicationData();
    updateVehicleDisplays();
    displayMaintenanceRecords();
    updateCostDisplays();
    refreshMaintenanceBoards();
}

/**
 * Refresh every display that depends on the vehicle list.
 */
function updateVehicleDisplays() {
    displayVehicles();
    populateVehicleDropdown();

    const totalVehicles = getElement("totalVehicles");
    if (totalVehicles) {
        totalVehicles.textContent = vehicles.length;
    }

    // Retain the custom event in case another part of the application uses it.
    saveApplicationData();
    document.dispatchEvent(new CustomEvent("vehiclesUpdated"));
    refreshMaintenanceBoards();
}

/**
 * Render all vehicle cards.
 */
function displayVehicles() {
    const vehicleList = getElement("vehicleList");
    const emptyMessage = getElement("emptyVehicles");

    if (!vehicleList || !emptyMessage) {
        return;
    }

    vehicleList.replaceChildren();
    emptyMessage.style.display = vehicles.length === 0 ? "block" : "none";

    vehicles.forEach(vehicle => {
        vehicleList.appendChild(createVehicleCard(vehicle));
    });

    const totalVehicles = getElement("totalVehicles");
    if (totalVehicles) {
        totalVehicles.textContent = vehicles.length;
    }
}

/**
 * Build and return one vehicle card.
 */
function createVehicleCard(vehicle) {
    const card = document.createElement("div");
    card.className = "vehicle-card";

    const image = document.createElement("div");
    image.className = "vehicle-image";
    image.textContent = "🚘";

    const details = document.createElement("div");
    details.className = "vehicle-details";

    const status = document.createElement("span");
    status.className = "vehicle-status";
    status.textContent = "Active";

    const title = document.createElement("h3");
    title.textContent = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;

    const idText = document.createElement("p");
    idText.textContent = `Vehicle ID: VH-${vehicle.id}`;

    const info = document.createElement("div");
    info.className = "vehicle-info";

    const mileageInfo = document.createElement("div");
    const mileageLabel = document.createElement("small");
    mileageLabel.textContent = "Mileage";

    const mileageValue = document.createElement("strong");
    mileageValue.textContent = `${vehicle.mileage.toLocaleString()} mi`;

    mileageInfo.append(mileageLabel, mileageValue);
    info.appendChild(mileageInfo);

    const actions = document.createElement("div");
    actions.className = "vehicle-card-actions";

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "edit-vehicle";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => editVehicle(vehicle.id));

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "delete-vehicle";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteVehicle(vehicle.id));

    actions.append(editButton, deleteButton);
    details.append(status, title, idText, info, actions);
    card.append(image, details);

    return card;
}


// ============================================================
// 4. MAINTENANCE RECORD MANAGEMENT
// ============================================================

/**
 * Show the maintenance form and refresh its vehicle options.
 */
function showMaintenanceForm() {
    populateVehicleDropdown();

    const container = getElement("maintenanceFormContainer");
    if (container) {
        container.style.display = "block";
    }
}

/**
 * Reset and hide the maintenance form.
 */
function resetMaintenanceForm() {
    getElement("maintenanceForm")?.reset();
    const recordIDInput = getElement("maintenanceRecordID");
    if (recordIDInput) {
        recordIDInput.value = "";
    }

    setMaintenanceSubmitMode(false);
    clearMaintenanceErrors();

    const container = getElement("maintenanceFormContainer");
    if (container) {
        container.style.display = "none";
    }
}

/**
 * Add a hidden record ID field if the HTML form does not already contain one.
 * This lets the same form handle both adding and editing records.
 */
function ensureMaintenanceRecordIDField() {
    const form = getElement("maintenanceForm");
    if (!form || getElement("maintenanceRecordID")) {
        return;
    }

    const input = document.createElement("input");
    input.type = "hidden";
    input.id = "maintenanceRecordID";
    input.name = "maintenanceRecordID";
    form.appendChild(input);
}

/** Update the form's submit label when switching between add and edit. */
function setMaintenanceSubmitMode(isEditing) {
    const submitButton = getElement("maintenanceForm")?.querySelector(
        'button[type="submit"], input[type="submit"]'
    );

    if (submitButton) {
        const label = isEditing ? "Save Changes" : "Add Maintenance Record";
        if (submitButton.tagName === "INPUT") {
            submitButton.value = label;
        } else {
            submitButton.textContent = label;
        }
    }

    const title = getElement("maintenanceFormTitle");
    if (title) {
        title.textContent = isEditing ? "Edit Maintenance Record" : "Add Maintenance Record";
    }
}

/**
 * Populate the maintenance vehicle selector from the current vehicle list.
 */
function populateVehicleDropdown() {
    const vehicleSelect = getElement("maintenanceVehicle");

    if (!vehicleSelect) {
        return;
    }

    vehicleSelect.replaceChildren();

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "Select a vehicle";
    vehicleSelect.appendChild(defaultOption);

    vehicles.forEach(vehicle => {
        const option = document.createElement("option");
        option.value = vehicle.id;
        option.textContent = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
        vehicleSelect.appendChild(option);
    });

    populateMaintenanceFilterVehicles();
}

/**
 * Populate the vehicle filter without changing the selected filter when possible.
 */
function populateMaintenanceFilterVehicles() {
    const filter = getElement("filterVehicle");
    if (!filter) return;

    const selectedValue = filter.value;
    filter.replaceChildren();

    const allOption = document.createElement("option");
    allOption.value = "";
    allOption.textContent = "All vehicles";
    filter.appendChild(allOption);

    vehicles.forEach(vehicle => {
        const option = document.createElement("option");
        option.value = String(vehicle.id);
        option.textContent = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
        filter.appendChild(option);
    });

    filter.value = [...filter.options].some(option => option.value === selectedValue)
        ? selectedValue : "";
}

/**
 * Set up maintenance history filters. Date filtering uses an inclusive range.
 */
function initializeMaintenanceFilters() {
    ["filterVehicle", "filterCategory", "filterDateFrom", "filterDateTo"]
        .forEach(id => getElement(id)?.addEventListener("change", displayMaintenanceRecords));

    getElement("clearMaintenanceFilters")?.addEventListener("click", () => {
        ["filterVehicle", "filterCategory", "filterDateFrom", "filterDateTo"]
            .forEach(id => { if (getElement(id)) getElement(id).value = ""; });
        displayMaintenanceRecords();
    });

    populateMaintenanceFilterVehicles();
}

/**
 * Handle maintenance form submission.
 */
function handleMaintenanceFormSubmit(event) {
    event.preventDefault();
    clearMaintenanceErrors();

    const recordID = getElement("maintenanceRecordID")?.value || "";
    const vehicleID = getElement("maintenanceVehicle")?.value || "";
    const category = getElement("maintenanceCategory")?.value || "";
    const description = getElement("maintenanceDescription")?.value.trim() || "";
    const date = getElement("maintenanceDate")?.value || "";
    const mileageInput = getElement("maintenanceMileage");
    const costInput = getElement("maintenanceCost");

    const mileageValue = mileageInput?.value.trim() || "";
    const costValue = costInput?.value.trim() || "";
    const mileage = Number(mileageValue);
    const cost = Number(costValue);

    const selectedVehicle = vehicles.find(
        vehicle => vehicle.id === Number(vehicleID)
    );

    if (!validateMaintenanceRecord({
        vehicleID,
        selectedVehicle,
        category,
        description,
        date,
        mileageInput,
        mileageValue,
        mileage,
        costInput,
        costValue,
        cost
    })) {
        return;
    }

    const recordData = {
        vehicle: selectedVehicle,
        category,
        description,
        date,
        mileage,
        cost
    };

    if (recordID) {
        updateMaintenanceRecord(Number(recordID), recordData);
    } else {
        addMaintenanceRecord(recordData);
    }

    resetMaintenanceForm();
    displayMaintenanceRecords();
    updateCostDisplays();
    saveApplicationData();
    refreshMaintenanceBoards();
}

/**
 * Validate the maintenance form fields.
 */
function validateMaintenanceRecord(data) {
    let isValid = true;

    if (!data.category) {
        showMaintenanceError(
            getElement("maintenanceCategory"),
            "maintenanceCategoryError",
            "Please select a maintenance category."
        );
        isValid = false;
    }

    if (!data.vehicleID || !data.selectedVehicle) {
        showMaintenanceError(
            getElement("maintenanceVehicle"),
            "vehicleError",
            "Please select a registered vehicle."
        );
        isValid = false;
    }

    if (!data.description) {
        showMaintenanceError(
            getElement("maintenanceDescription"),
            "descriptionError",
            "Please enter the type of maintenance performed."
        );
        isValid = false;
    }

    if (!data.date) {
        showMaintenanceError(
            getElement("maintenanceDate"),
            "dateError",
            "Please select the date of maintenance."
        );
        isValid = false;
    } else if (data.date > getTodayDate()) {
        showMaintenanceError(
            getElement("maintenanceDate"),
            "dateError",
            "Maintenance date cannot be in the future."
        );
        isValid = false;
    }

    if (!data.mileageValue) {
        showMaintenanceError(
            data.mileageInput,
            "maintenanceMileageError",
            "Please enter the vehicle mileage."
        );
        isValid = false;
    } else if (!Number.isInteger(data.mileage) || data.mileage < 0) {
        showMaintenanceError(
            data.mileageInput,
            "maintenanceMileageError",
            "Mileage must be a non-negative whole number."
        );
        isValid = false;
    } else if (
        data.selectedVehicle &&
        data.mileage > data.selectedVehicle.mileage
    ) {
        showMaintenanceError(
            data.mileageInput,
            "maintenanceMileageError",
            "Mileage cannot exceed the vehicle's current recorded mileage."
        );
        isValid = false;
    }

    if (!data.costValue) {
        showMaintenanceError(
            data.costInput,
            "costError",
            "Please enter the maintenance cost."
        );
        isValid = false;
    } else if (!Number.isFinite(data.cost) || data.cost < 0) {
        showMaintenanceError(
            data.costInput,
            "costError",
            "Cost must be a valid non-negative amount."
        );
        isValid = false;
    }

    return isValid;
}

/**
 * Create and store a maintenance record.
 */
function addMaintenanceRecord({ vehicle, category, description, date, mileage, cost }) {
    const record = {
        id: Date.now(),
        vehicleID: vehicle.id,
        vehicleName: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
        category,
        description,
        date,
        mileage,
        cost
    };

    maintenanceRecords.push(record);
    saveApplicationData();
    return record;
}

/**
 * Update an existing maintenance record with the values from the form.
 */
function updateMaintenanceRecord(recordID, { vehicle, category, description, date, mileage, cost }) {
    const record = maintenanceRecords.find(item => item.id === recordID);

    if (!record) {
        return false;
    }

    Object.assign(record, {
        vehicleID: vehicle.id,
        vehicleName: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
        category,
        description,
        date,
        mileage,
        cost
    });

    saveApplicationData();
    return true;
}

/**
 * Delete a maintenance record and refresh the history and expense totals.
 */
function deleteMaintenanceRecord(recordID) {
    const recordIndex = maintenanceRecords.findIndex(
        record => record.id === recordID
    );

    if (recordIndex === -1) {
        return false;
    }

    const record = maintenanceRecords[recordIndex];
    const confirmed = window.confirm(
        `Delete the maintenance record "${record.description}" for ${record.vehicleName}?`
    );

    if (!confirmed) {
        return false;
    }

    maintenanceRecords.splice(recordIndex, 1);
    saveApplicationData();

    // If this record is currently being edited, close and reset the form.
    const editingRecordID = getElement("maintenanceRecordID")?.value;
    if (editingRecordID && Number(editingRecordID) === recordID) {
        resetMaintenanceForm();
    }

    displayMaintenanceRecords();
    updateCostDisplays();
    refreshMaintenanceBoards();
    return true;
}

/**
 * Load an existing maintenance record into the form for editing.
 */
function editMaintenanceRecord(recordID) {
    const record = maintenanceRecords.find(item => item.id === recordID);
    if (!record) {
        return;
    }

    populateVehicleDropdown();
    getElement("maintenanceRecordID").value = record.id;
    getElement("maintenanceVehicle").value = String(record.vehicleID);
    getElement("maintenanceCategory").value = record.category || "";
    getElement("maintenanceDescription").value = record.description;
    getElement("maintenanceDate").value = record.date;
    getElement("maintenanceMileage").value = record.mileage;
    getElement("maintenanceCost").value = record.cost;

    clearMaintenanceErrors();
    setMaintenanceSubmitMode(true);

    const container = getElement("maintenanceFormContainer");
    if (container) {
        container.style.display = "block";
        container.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
}

/**
 * Render maintenance records, newest date first.
 */
function displayMaintenanceRecords() {
    const tableBody = getElement("maintenanceTableBody");
    const emptyMessage = getElement("emptyMaintenance");

    if (!tableBody || !emptyMessage) {
        return;
    }

    tableBody.replaceChildren();

    const vehicleFilter = getElement("filterVehicle")?.value || "";
    const categoryFilter = getElement("filterCategory")?.value || "";
    const dateFrom = getElement("filterDateFrom")?.value || "";
    const dateTo = getElement("filterDateTo")?.value || "";

    const filteredRecords = maintenanceRecords.filter(record => {
        const matchesVehicle = !vehicleFilter || String(record.vehicleID) === vehicleFilter;
        const matchesCategory = !categoryFilter || (record.category || "Uncategorized") === categoryFilter;
        const matchesStartDate = !dateFrom || record.date >= dateFrom;
        const matchesEndDate = !dateTo || record.date <= dateTo;
        return matchesVehicle && matchesCategory && matchesStartDate && matchesEndDate;
    });

    const sortedRecords = [...filteredRecords].sort(
        (first, second) => second.date.localeCompare(first.date)
    );

    sortedRecords.forEach(record => {
        tableBody.appendChild(createMaintenanceRow(record));
    });

    emptyMessage.textContent = maintenanceRecords.length === 0
        ? "No maintenance records have been added yet."
        : "No maintenance records match the selected filters.";
    emptyMessage.style.display = sortedRecords.length === 0 ? "block" : "none";
}

/**
 * Build and return one maintenance table row.
 */
function createMaintenanceRow(record) {
    const row = document.createElement("tr");

    const vehicleCell = document.createElement("td");
    vehicleCell.textContent = record.vehicleName;

    const categoryCell = document.createElement("td");
    categoryCell.textContent = record.category || "Uncategorized";

    const descriptionCell = document.createElement("td");
    descriptionCell.textContent = record.description;

    const dateCell = document.createElement("td");
    dateCell.textContent = new Date(
        `${record.date}T00:00:00`
    ).toLocaleDateString();

    const mileageCell = document.createElement("td");
    mileageCell.textContent = `${record.mileage.toLocaleString()} mi`;

    const costCell = document.createElement("td");
    costCell.textContent = formatCurrency(record.cost);

    const actionsCell = document.createElement("td");
    actionsCell.className = "maintenance-record-actions";

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "edit-maintenance-record";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => editMaintenanceRecord(record.id));

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "delete-maintenance-record";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => deleteMaintenanceRecord(record.id));

    actionsCell.append(editButton, deleteButton);

    row.append(
        vehicleCell,
        categoryCell,
        descriptionCell,
        dateCell,
        mileageCell,
        costCell,
        actionsCell
    );

    return row;
}


// ============================================================
// 5. COST TRACKING
// ============================================================

/**
 * Calculate the total cost of a set of maintenance records.
 * The optional parameter makes this function easy to test independently.
 */
function costTracker(records = maintenanceRecords) {
    const totalCost = records.reduce(
        (sum, record) => sum + Number(record.cost || 0),
        0
    );

    return Number(totalCost.toFixed(2));
}

/**
 * Update all cost summary elements.
 */
function updateCostDisplays() {
    const formattedTotal = formatCurrency(costTracker());

    const dashboard = getElement("expenseDashboard");
    const summary = getElement("expenseSummary");

    if (dashboard) {
        dashboard.textContent = formattedTotal;
    }

    if (summary) {
        summary.textContent = formattedTotal;
    }
}


// ============================================================
// 6. VALIDATION AND ERROR DISPLAY HELPERS
// ============================================================

/**
 * Display a vehicle validation error.
 */
function showVehicleError(errorID, message) {
    const errorElement = getElement(errorID);

    if (errorElement) {
        errorElement.textContent = message;
    }

    const inputID = {
        makeError: "vehicleMake",
        modelError: "vehicleModel",
        yearError: "vehicleYear",
        mileageError: "vehicleMileage"
    }[errorID];

    getElement(inputID)?.classList.add("invalid");
}

/**
 * Clear all vehicle validation messages and input styles.
 */
function clearVehicleErrors() {
    const errorIDs = [
        "makeError",
        "modelError",
        "yearError",
        "mileageError"
    ];

    const inputIDs = [
        "vehicleMake",
        "vehicleModel",
        "vehicleYear",
        "vehicleMileage"
    ];

    errorIDs.forEach(id => {
        const errorElement = getElement(id);
        if (errorElement) {
            errorElement.textContent = "";
        }
    });

    inputIDs.forEach(id => {
        const input = getElement(id);
        input?.classList.remove("invalid", "valid");
    });
}

/**
 * Display a maintenance validation error.
 */
function showMaintenanceError(input, errorID, message) {
    const errorElement = getElement(errorID);

    if (errorElement) {
        errorElement.textContent = message;
    }

    input?.classList.add("invalid");
}

/**
 * Clear all maintenance validation messages and input styles.
 */
function clearMaintenanceErrors() {
    const errorIDs = [
        "vehicleError",
        "maintenanceCategoryError",
        "descriptionError",
        "dateError",
        "maintenanceMileageError",
        "costError"
    ];

    const inputIDs = [
        "maintenanceVehicle",
        "maintenanceCategory",
        "maintenanceDescription",
        "maintenanceDate",
        "maintenanceMileage",
        "maintenanceCost"
    ];

    errorIDs.forEach(id => {
        const errorElement = getElement(id);
        if (errorElement) {
            errorElement.textContent = "";
        }
    });

    inputIDs.forEach(id => {
        getElement(id)?.classList.remove("invalid", "valid");
    });
}



// ============================================================
// 7. FUTURE MAINTENANCE SCHEDULING
// ============================================================

let saveQueue = Promise.resolve();
function saveApplicationData() {
    const snapshot = { vehicles, maintenanceRecords, scheduledMaintenance };

    if (isGuestMode) {
        // This branch writes only to browser storage; it never calls the backend.
        localStorage.setItem(GUEST_STORAGE_KEYS.vehicles, JSON.stringify(snapshot.vehicles));
        localStorage.setItem(GUEST_STORAGE_KEYS.completedRecords, JSON.stringify(snapshot.maintenanceRecords));
        localStorage.setItem(GUEST_STORAGE_KEYS.scheduledTasks, JSON.stringify(snapshot.scheduledMaintenance));
        return Promise.resolve();
    }

    saveQueue = saveQueue.then(() => window.apiRequest("/data/snapshot", {
        method: "PUT",
        body: JSON.stringify(snapshot)
    })).catch(error => {
        console.error("Unable to save AutoCare data to the server.", error);
        let notice = getElement("apiSaveError");
        if (!notice) {
            notice = document.createElement("div");
            notice.id = "apiSaveError";
            notice.style.cssText = "position:fixed;bottom:16px;left:16px;right:16px;z-index:9999;padding:12px 16px;background:#8b1e1e;color:#fff;border-radius:8px;";
            document.body.appendChild(notice);
        }
        notice.textContent = `Changes could not be saved: ${error.message}. Check your connection and sign in again.`;
    });
    return saveQueue;
}

function initializeScheduledMaintenanceEvents() {
    const form = getElement("scheduledMaintenanceForm");
    const typeSelect = getElement("scheduleType");
    const cancelButton = getElement("cancelScheduledForm");
    const addButton = getElement("showScheduledForm");

    form?.addEventListener("submit", handleScheduledMaintenanceSubmit);
    typeSelect?.addEventListener("change", toggleScheduleFields);
    cancelButton?.addEventListener("click", resetScheduledMaintenanceForm);
    addButton?.addEventListener("click", showScheduledMaintenanceForm);

    getElement("scheduledVehicle")?.addEventListener("change", refreshScheduleMileageHint);
    toggleScheduleFields();
    populateScheduledVehicleDropdown();
}

function showScheduledMaintenanceForm() {
    resetScheduledMaintenanceForm(false);
    populateScheduledVehicleDropdown();
    const container = getElement("scheduledFormContainer");
    if (container) {
        container.hidden = false;
        container.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
}

function resetScheduledMaintenanceForm(hide = true) {
    getElement("scheduledMaintenanceForm")?.reset();
    const idField = getElement("scheduledTaskID");
    if (idField) idField.value = "";
    const title = getElement("scheduledFormTitle");
    if (title) title.textContent = "Schedule Maintenance";
    const submit = getElement("scheduledSubmitButton");
    if (submit) submit.textContent = "Save Scheduled Maintenance";
    clearScheduledErrors();
    toggleScheduleFields();
    if (hide) {
        const container = getElement("scheduledFormContainer");
        if (container) container.hidden = true;
    }
}

function toggleScheduleFields() {
    const type = getElement("scheduleType")?.value || "date";
    const dateGroup = getElement("scheduleDateGroup");
    const mileageGroup = getElement("scheduleMileageGroup");
    if (dateGroup) dateGroup.hidden = type !== "date";
    if (mileageGroup) mileageGroup.hidden = type !== "mileage";
}

function populateScheduledVehicleDropdown() {
    const select = getElement("scheduledVehicle");
    if (!select) return;

    const previous = select.value;
    select.replaceChildren();
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a vehicle";
    select.appendChild(placeholder);

    vehicles.forEach(vehicle => {
        const option = document.createElement("option");
        option.value = String(vehicle.id);
        option.textContent = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
        select.appendChild(option);
    });

    if (vehicles.some(vehicle => String(vehicle.id) === previous)) {
        select.value = previous;
    }
    refreshScheduleMileageHint();
}

function refreshScheduleMileageHint() {
    const vehicleID = Number(getElement("scheduledVehicle")?.value);
    const vehicle = vehicles.find(item => item.id === vehicleID);
    const hint = getElement("scheduleMileageHint");
    if (hint) {
        hint.textContent = vehicle
            ? `Current recorded mileage: ${Number(vehicle.mileage).toLocaleString()} miles`
            : "Select a vehicle to see its current mileage.";
    }
}

function handleScheduledMaintenanceSubmit(event) {
    event.preventDefault();
    clearScheduledErrors();

    const id = getElement("scheduledTaskID")?.value || "";
    const vehicleID = Number(getElement("scheduledVehicle")?.value);
    const vehicle = vehicles.find(item => item.id === vehicleID);
    const category = getElement("scheduledCategory")?.value || "";
    const description = getElement("scheduledDescription")?.value.trim() || "";
    const scheduleType = getElement("scheduleType")?.value || "date";
    const dueDate = getElement("scheduledDate")?.value || "";
    const dueMileageValue = getElement("scheduledMileage")?.value || "";
    const dueMileage = Number(dueMileageValue);

    let valid = true;
    if (!vehicle) {
        showScheduledError("scheduledVehicleError", "Select a registered vehicle.");
        valid = false;
    }
    if (!category) {
        showScheduledError("scheduledCategoryError", "Select a maintenance category.");
        valid = false;
    }
    if (!description) {
        showScheduledError("scheduledDescriptionError", "Enter a task description.");
        valid = false;
    }

    if (scheduleType === "date") {
        if (!dueDate) {
            showScheduledError("scheduledDateError", "Choose a due date.");
            valid = false;
        } else if (dueDate < getTodayDate()) {
            showScheduledError("scheduledDateError", "Choose today or a future date. Past-due tasks belong in the overdue board.");
            valid = false;
        }
    } else {
        if (!dueMileageValue || !Number.isInteger(dueMileage) || dueMileage < 0) {
            showScheduledError("scheduledMileageError", "Enter a valid whole-number mileage.");
            valid = false;
        } else if (vehicle && dueMileage <= Number(vehicle.mileage)) {
            showScheduledError("scheduledMileageError", "Due mileage must be greater than the vehicle's current mileage.");
            valid = false;
        }
    }

    if (!valid) return;

    const taskData = {
        vehicleID: vehicle.id,
        vehicleName: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
        category,
        description,
        scheduleType,
        dueDate: scheduleType === "date" ? dueDate : "",
        dueMileage: scheduleType === "mileage" ? dueMileage : null,
        createdAt: new Date().toISOString()
    };

    if (id) {
        const existing = scheduledMaintenance.find(task => task.id === Number(id));
        if (existing) Object.assign(existing, taskData);
    } else {
        scheduledMaintenance.push({ id: Date.now(), ...taskData });
    }

    saveApplicationData();
    resetScheduledMaintenanceForm();
    refreshMaintenanceBoards();
}

function showScheduledError(id, message) {
    const node = getElement(id);
    if (node) node.textContent = message;
}

function clearScheduledErrors() {
    [
        "scheduledVehicleError",
        "scheduledCategoryError",
        "scheduledDescriptionError",
        "scheduledDateError",
        "scheduledMileageError"
    ].forEach(id => {
        const node = getElement(id);
        if (node) node.textContent = "";
    });
    [
        "scheduledVehicle",
        "scheduledCategory",
        "scheduledDescription",
        "scheduledDate",
        "scheduledMileage"
    ].forEach(id => getElement(id)?.classList.remove("invalid"));
}

function editScheduledMaintenance(taskID) {
    const task = scheduledMaintenance.find(item => item.id === taskID);
    if (!task) return;

    populateScheduledVehicleDropdown();
    getElement("scheduledTaskID").value = task.id;
    getElement("scheduledVehicle").value = String(task.vehicleID);
    getElement("scheduledCategory").value = task.category;
    getElement("scheduledDescription").value = task.description;
    getElement("scheduleType").value = task.scheduleType;
    getElement("scheduledDate").value = task.dueDate || "";
    getElement("scheduledMileage").value = task.dueMileage ?? "";
    toggleScheduleFields();

    const title = getElement("scheduledFormTitle");
    if (title) title.textContent = "Edit Scheduled Maintenance";
    const submit = getElement("scheduledSubmitButton");
    if (submit) submit.textContent = "Save Changes";
    const container = getElement("scheduledFormContainer");
    if (container) {
        container.hidden = false;
        container.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
}

function deleteScheduledMaintenance(taskID) {
    const task = scheduledMaintenance.find(item => item.id === taskID);
    if (!task) return;

    if (!window.confirm(`Delete scheduled task "${task.description}"?`)) return;

    scheduledMaintenance = scheduledMaintenance.filter(item => item.id !== taskID);
    if (Number(getElement("scheduledTaskID")?.value) === taskID) {
        resetScheduledMaintenanceForm();
    }
    saveApplicationData();
    refreshMaintenanceBoards();
}

function markScheduledMaintenanceComplete(taskID) {
    const task = scheduledMaintenance.find(item => item.id === taskID);
    if (!task) return;

    const vehicle = vehicles.find(item => item.id === task.vehicleID);
    if (!vehicle) return;

    const completedMileage = task.scheduleType === "mileage"
        ? Number(task.dueMileage)
        : Number(vehicle.mileage);

    maintenanceRecords.push({
        id: Date.now(),
        vehicleID: vehicle.id,
        vehicleName: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
        category: task.category,
        description: task.description,
        date: getTodayDate(),
        mileage: completedMileage,
        cost: 0
    });

    scheduledMaintenance = scheduledMaintenance.filter(item => item.id !== taskID);
    saveApplicationData();
    displayMaintenanceRecords();
    updateCostDisplays();
    refreshMaintenanceBoards();
}

function getMaintenanceTaskStatus(task, today = getTodayDate()) {
    const vehicle = vehicles.find(item => item.id === task.vehicleID);
    if (!vehicle) return "overdue";

    if (task.scheduleType === "date") {
        if (task.dueDate < today) return "overdue";
        const cutoff = new Date(`${today}T00:00:00`);
        cutoff.setDate(cutoff.getDate() + 30);
        const cutoffDate = [
            cutoff.getFullYear(),
            String(cutoff.getMonth() + 1).padStart(2, "0"),
            String(cutoff.getDate()).padStart(2, "0")
        ].join("-");
        return task.dueDate <= cutoffDate ? "upcoming" : "later";
    }

    const currentMileage = Number(vehicle.mileage);
    const dueMileage = Number(task.dueMileage);
    if (dueMileage <= currentMileage) return "overdue";
    return dueMileage - currentMileage <= 1000 ? "upcoming" : "later";
}

function refreshMaintenanceBoards() {
    const upcoming = scheduledMaintenance.filter(task => getMaintenanceTaskStatus(task) === "upcoming");
    const overdue = scheduledMaintenance.filter(task => getMaintenanceTaskStatus(task) === "overdue");

    const later = scheduledMaintenance.filter(task => getMaintenanceTaskStatus(task) === "later");
    renderScheduledBoard("upcomingMaintenanceBoard", "emptyUpcomingBoard", upcoming, "upcoming");
    renderScheduledBoard("overdueMaintenanceBoard", "emptyOverdueBoard", overdue, "overdue");
    renderScheduledBoard("laterMaintenanceBoard", "emptyLaterBoard", later, "later");

    const pageUpcoming = getElement("maintenancePageUpcomingCount");
    const pageOverdue = getElement("maintenancePageOverdueCount");
    if (pageUpcoming) pageUpcoming.textContent = upcoming.length;
    if (pageOverdue) pageOverdue.textContent = overdue.length;

    const upcomingCounter = getElement("upcomingMaintenance");
    const overdueCounter = getElement("overdueMaintenance");
    if (upcomingCounter) upcomingCounter.textContent = upcoming.length;
    if (overdueCounter) overdueCounter.textContent = overdue.length;

    const preview = getElement("dashboardUpcomingPreview");
    if (preview) {
        preview.replaceChildren();
        if (upcoming.length === 0) {
            const message = document.createElement("p");
            message.className = "empty-maintenance-message";
            message.textContent = "No maintenance due soon.";
            preview.appendChild(message);
        } else {
            upcoming.slice(0, 3).forEach(task => {
                const item = document.createElement("div");
                item.className = "maintenance-item";
                const icon = document.createElement("div");
                icon.className = "maintenance-icon";
                icon.textContent = "🔧";
                const info = document.createElement("div");
                info.className = "maintenance-info";
                const heading = document.createElement("h4");
                heading.textContent = task.description;
                const description = document.createElement("p");
                description.textContent = task.vehicleName;
                const due = document.createElement("small");
                due.textContent = task.scheduleType === "date"
                    ? `Due ${new Date(`${task.dueDate}T00:00:00`).toLocaleDateString()}`
                    : `Due at ${Number(task.dueMileage).toLocaleString()} miles`;
                info.append(heading, description, due);
                item.append(icon, info);
                preview.appendChild(item);
            });
        }
    }
}

function renderScheduledBoard(boardID, emptyID, tasks, status) {
    const board = getElement(boardID);
    const empty = getElement(emptyID);
    if (!board || !empty) return;

    board.replaceChildren();
    empty.hidden = tasks.length > 0;

    tasks.sort((a, b) => {
        if (a.scheduleType === "date" && b.scheduleType === "date") return a.dueDate.localeCompare(b.dueDate);
        if (a.scheduleType === "mileage" && b.scheduleType === "mileage") return a.dueMileage - b.dueMileage;
        return a.scheduleType.localeCompare(b.scheduleType);
    }).forEach(task => board.appendChild(createScheduledTaskCard(task, status)));
}

function createScheduledTaskCard(task, status) {
    const card = document.createElement("article");
    card.className = "scheduled-task-card";

    const details = document.createElement("div");
    details.className = "scheduled-task-details";

    const title = document.createElement("h3");
    title.textContent = task.description;

    const meta = document.createElement("p");
    meta.textContent = `${task.vehicleName} • ${task.category}`;

    const due = document.createElement("small");
    due.textContent = task.scheduleType === "date"
        ? `Due ${new Date(`${task.dueDate}T00:00:00`).toLocaleDateString()}`
        : `Due at ${Number(task.dueMileage).toLocaleString()} miles`;

    const label = document.createElement("span");
    label.className = `status ${status === "overdue" ? "overdue-label" : status === "upcoming" ? "upcoming-label" : "scheduled-label"}`;
    label.textContent = status === "overdue" ? "Overdue" : status === "upcoming" ? "Due soon" : "Scheduled";

    details.append(title, meta, due);
    const actions = document.createElement("div");
    actions.className = "scheduled-task-actions";

    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "edit-maintenance-record";
    edit.textContent = "Edit";
    edit.addEventListener("click", () => editScheduledMaintenance(task.id));

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "delete-maintenance-record";
    remove.textContent = "Delete";
    remove.addEventListener("click", () => deleteScheduledMaintenance(task.id));

    const complete = document.createElement("button");
    complete.type = "button";
    complete.className = "complete-maintenance-task";
    complete.textContent = "Mark complete";
    complete.addEventListener("click", () => markScheduledMaintenanceComplete(task.id));

    actions.append(edit, remove, complete);
    card.append(details, label, actions);
    return card;
}

// ============================================================
// START THE APPLICATION
// ============================================================

document.addEventListener("DOMContentLoaded", () => { initializeApp(); });