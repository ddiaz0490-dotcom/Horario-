// Base de datos IndexedDB para almacenar datos localmente
class ScheduleDB {
    constructor() {
        this.dbName = 'HorarioDB';
        this.version = 1;
        this.db = null;
    }

    // Inicializar la base de datos
    async init() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.dbName, this.version);
            
            request.onerror = () => reject(request.error);
            
            request.onsuccess = () => {
                this.db = request.result;
                console.log('Base de datos inicializada');
                resolve();
            };
            
            request.onupgradeneeded = (event) => {
                const db = event.target.result;
                
                // Crear almacén para empleados
                if (!db.objectStoreNames.contains('employees')) {
                    const store = db.createObjectStore('employees', { keyPath: 'id' });
                    store.createIndex('category', 'category', { unique: false });
                    store.createIndex('type', 'type', { unique: false });
                }
                
                // Crear almacén para configuraciones
                if (!db.objectStoreNames.contains('settings')) {
                    db.createObjectStore('settings', { keyPath: 'key' });
                }
                
                // Crear almacén para historial
                if (!db.objectStoreNames.contains('history')) {
                    const historyStore = db.createObjectStore('history', { 
                        keyPath: 'id',
                        autoIncrement: true 
                    });
                    historyStore.createIndex('date', 'date', { unique: false });
                }
            };
        });
    }

    // Obtener todos los empleados
    async getAllEmployees() {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['employees'], 'readonly');
            const store = transaction.objectStore('employees');
            const request = store.getAll();
            
            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result || []);
        });
    }

    // Guardar/actualizar empleado
    async saveEmployee(employee) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['employees'], 'readwrite');
            const store = transaction.objectStore('employees');
            const request = store.put(employee);
            
            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result);
        });
    }

    // Eliminar empleado
    async deleteEmployee(id) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['employees'], 'readwrite');
            const store = transaction.objectStore('employees');
            const request = store.delete(id);
            
            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve();
        });
    }

    // Guardar configuración
    async saveSetting(key, value) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['settings'], 'readwrite');
            const store = transaction.objectStore('settings');
            const request = store.put({ key, value });
            
            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve();
        });
    }

    // Obtener configuración
    async getSetting(key) {
        return new Promise((resolve, reject) => {
            const transaction = this.db.transaction(['settings'], 'readonly');
            const store = transaction.objectStore('settings');
            const request = store.get(key);
            
            request.onerror = () => reject(request.error);
            request.onsuccess = () => resolve(request.result ? request.result.value : null);
        });
    }

    // Exportar todos los datos
    async exportData() {
        const employees = await this.getAllEmployees();
        const settings = {};
        
        // Obtener todas las configuraciones
        const transaction = this.db.transaction(['settings'], 'readonly');
        const store = transaction.objectStore('settings');
        const request = store.getAll();
        
        await new Promise((resolve) => {
            request.onsuccess = () => {
                request.result.forEach(item => {
                    settings[item.key] = item.value;
                });
                resolve();
            };
        });
        
        return {
            employees,
            settings,
            exportDate: new Date().toISOString(),
            version: '1.0'
        };
    }

    // Importar datos
    async importData(data) {
        // Limpiar datos existentes
        const transaction = this.db.transaction(['employees', 'settings'], 'readwrite');
        const empStore = transaction.objectStore('employees');
        const setStore = transaction.objectStore('settings');
        
        // Limpiar empleados
        empStore.clear();
        
        // Agregar nuevos empleados
        data.employees.forEach(employee => {
            empStore.add(employee);
        });
        
        // Limpiar y agregar configuraciones
        setStore.clear();
        Object.entries(data.settings).forEach(([key, value]) => {
            setStore.add({ key, value });
        });
        
        return new Promise((resolve, reject) => {
            transaction.oncomplete = () => resolve();
            transaction.onerror = () => reject(transaction.error);
        });
    }

    // Cargar datos iniciales (si la base está vacía)
    async loadInitialData() {
        const employees = await this.getAllEmployees();
        
        if (employees.length === 0) {
            console.log('Cargando datos iniciales...');
            
            // Datos iniciales del Excel
            const initialData = [
                {
                    id: 'JP-01',
                    name: 'CARLOS',
                    category: 'jefe',
                    type: 'jefe',
                    assignments: ['1','1','1','1','1','1','0','2','2','0','2','2','2','1D','1']
                },
                {
                    id: 'JP-02',
                    name: 'MARTA',
                    category: 'jefe',
                    type: 'jefe',
                    assignments: ['2','2','0','2','2','2','1D','1','1','1','1','1','1','0','2']
                },
                {
                    id: 'ADM-01',
                    name: 'PEDRO',
                    category: 'admin',
                    type: 'admin',
                    assignments: Array(15).fill('A')
                },
                // ... agregar los 23 restantes
            ];
            
            for (const emp of initialData) {
                await this.saveEmployee(emp);
            }
            
            // Configuración inicial
            await this.saveSetting('total_days', 15);
            await this.saveSetting('min_vacations', 1);
            await this.saveSetting('coverage_t1', 7);
            await this.saveSetting('coverage_t2', 7);
            await this.saveSetting('coverage_t3', 3);
            await this.saveSetting('last_modified', new Date().toISOString());
        }
    }
}

// Instancia global de la base de datos
window.scheduleDB = new ScheduleDB();