// Aplicación principal del horario
class ScheduleApp {
    constructor() {
        this.db = window.scheduleDB;
        this.employees = [];
        this.currentPeriod = 1; // Semana actual
        this.totalDays = 15;
        
        // Inicializar
        this.init();
    }

    async init() {
        try {
            // Inicializar base de datos
            await this.db.init();
            
            // Cargar datos iniciales si es necesario
            await this.db.loadInitialData();
            
            // Cargar empleados
            await this.loadEmployees();
            
            // Renderizar tabla
            this.renderTable();
            
            // Actualizar estadísticas
            this.updateStats();
            
            // Configurar event listeners
            this.setupEventListeners();
            
            // Configurar Service Worker para PWA
            this.setupServiceWorker();
            
            console.log('Aplicación inicializada');
        } catch (error) {
            console.error('Error inicializando la aplicación:', error);
            this.showError('Error cargando la aplicación. Por favor recarga la página.');
        }
    }

    async loadEmployees() {
        this.employees = await this.db.getAllEmployees();
        console.log(`Cargados ${this.employees.length} empleados`);
    }

    renderTable() {
        const tbody = document.getElementById('table-body');
        tbody.innerHTML = '';
        
        this.employees.forEach(employee => {
            const row = this.createEmployeeRow(employee);
            tbody.appendChild(row);
        });
        
        // Actualizar totales
        document.getElementById('total-employees').textContent = this.employees.length;
    }

    createEmployeeRow(employee) {
        const row = document.createElement('tr');
        
        // ID
        const idCell = document.createElement('td');
        idCell.textContent = employee.id;
        row.appendChild(idCell);
        
        // Nombre
        const nameCell = document.createElement('td');
        nameCell.textContent = employee.name;
        row.appendChild(nameCell);
        
        // Categoría
        const catCell = document.createElement('td');
        catCell.textContent = this.getCategoryLabel(employee.category);
        catCell.className = `category-${employee.category}`;
        row.appendChild(catCell);
        
        // Tipo
        const typeCell = document.createElement('td');
        typeCell.textContent = this.getTypeLabel(employee.type);
        row.appendChild(typeCell);
        
        // Asignaciones por día
        for (let i = 0; i < this.totalDays; i++) {
            const dayCell = document.createElement('td');
            const value = employee.assignments[i] || '';
            dayCell.textContent = value;
            dayCell.className = `cell-${value}`;
            dayCell.contentEditable = 'true';
            dayCell.dataset.employeeId = employee.id;
            dayCell.dataset.day = i;
            
            // Evento para guardar al cambiar
            dayCell.addEventListener('blur', (e) => {
                this.saveCellChange(employee.id, i, e.target.textContent);
            });
            
            row.appendChild(dayCell);
        }
        
        // Acciones
        const actionsCell = document.createElement('td');
        actionsCell.innerHTML = `
            <button class="btn btn-sm btn-edit" data-id="${employee.id}">
                <i class="fas fa-edit"></i>
            </button>
            <button class="btn btn-sm btn-delete" data-id="${employee.id}">
                <i class="fas fa-trash"></i>
            </button>
        `;
        row.appendChild(actionsCell);
        
        return row;
    }

    getCategoryLabel(category) {
        const labels = {
            'jefe': 'Jefe Patio',
            'admin': 'Administrativo',
            'operativo': 'Operativo'
        };
        return labels[category] || category;
    }

    getTypeLabel(type) {
        const labels = {
            'jefe': 'Jefe',
            'admin': 'Admin',
            'medico': 'Médico',
            'estudiante': 'Estudiante',
            'comodin': 'Comodín',
            'normal': 'Normal'
        };
        return labels[type] || type;
    }

    async saveCellChange(employeeId, dayIndex, value) {
        try {
            const employee = this.employees.find(e => e.id === employeeId);
            if (!employee) return;
            
            // Validar valor
            const validValues = ['1', '2', '3', '1D', '1*', '2*', 'A', 'V', '0'];
            if (value && !validValues.includes(value)) {
                this.showError(`Valor inválido: ${value}. Use: ${validValues.join(', ')}`);
                return;
            }
            
            // Actualizar en memoria
            employee.assignments[dayIndex] = value;
            
            // Guardar en base de datos
            await this.db.saveEmployee(employee);
            
            // Actualizar estadísticas
            this.updateStats();
            
            // Mostrar confirmación
            this.showSuccess('Cambio guardado');
            
            // Actualizar hora de último guardado
            this.updateLastSaveTime();
        } catch (error) {
            console.error('Error guardando cambio:', error);
            this.showError('Error guardando el cambio');
        }
    }

    updateStats() {
        const today = new Date().getDate() % this.totalDays;
        let workingToday = 0;
        let vacationsToday = 0;
        
        this.employees.forEach(employee => {
            const assignment = employee.assignments[today];
            if (assignment && assignment !== '0' && assignment !== 'V' && assignment !== 'A') {
                workingToday++;
            }
            if (assignment === 'V') {
                vacationsToday++;
            }
        });
        
        document.getElementById('working-today').textContent = workingToday;
        document.getElementById('vacations-today').textContent = vacationsToday;
        
        // Actualizar alertas
        this.updateAlerts();
    }

    updateAlerts() {
        // Validar reglas
        const alerts = [];
        
        // 1. Mínimo 1 vacaciones
        const totalVacations = this.employees.filter(e => 
            e.assignments.some(a => a === 'V')
        ).length;
        
        if (totalVacations < 1) {
            alerts.push('ALERTA: Menos de 1 persona en vacaciones');
        }
        
        // 2. Validar cobertura por día
        for (let day = 0; day < this.totalDays; day++) {
            const t1Count = this.employees.filter(e => 
                ['1', '1D', '1*'].includes(e.assignments[day])
            ).length;
            
            const t2Count = this.employees.filter(e => 
                ['2', '2*'].includes(e.assignments[day])
            ).length;
            
            const t3Count = this.employees.filter(e => 
                e.assignments[day] === '3'
            ).length;
            
            if (t1Count !== 7) alerts.push(`Día ${day+1}: T1 tiene ${t1Count} personas (debe ser 7)`);
            if (t2Count !== 7) alerts.push(`Día ${day+1}: T2 tiene ${t2Count} personas (debe ser 7)`);
            if (t3Count !== 3) alerts.push(`Día ${day+1}: T3 tiene ${t3Count} personas (debe ser 3)`);
        }
        
        // Mostrar alertas
        const alertsCount = alerts.length;
        document.getElementById('alerts-count').textContent = alertsCount;
        
        // Actualizar lista de validaciones
        this.updateValidationList(alerts);
    }

    updateValidationList(alerts) {
        const container = document.getElementById('validation-list');
        container.innerHTML = '';
        
        if (alerts.length === 0) {
            container.innerHTML = `
                <div class="validation-item success">
                    <i class="fas fa-check-circle"></i> Todas las reglas se cumplen correctamente
                </div>
            `;
        } else {
            alerts.forEach(alert => {
                const item = document.createElement('div');
                item.className = 'validation-item error';
                item.innerHTML = `<i class="fas fa-exclamation-triangle"></i> ${alert}`;
                container.appendChild(item);
            });
        }
    }

    setupEventListeners() {
        // Botón guardar
        document.getElementById('btn-save').addEventListener('click', () => {
            this.saveAllChanges();
        });
        
        // Botón exportar
        document.getElementById('btn-export').addEventListener('click', () => {
            this.exportToExcel();
        });
        
        // Botón agregar
        document.getElementById('btn-add').addEventListener('click', () => {
            this.showAddEmployeeModal();
        });
        
        // Filtros
        document.getElementById('filter-category').addEventListener('change', (e) => {
            this.filterTable(e.target.value, 'category');
        });
        
        document.getElementById('filter-turn').addEventListener('change', (e) => {
            this.filterTable(e.target.value, 'turn');
        });
        
        // Navegación período
        document.getElementById('btn-prev').addEventListener('click', () => {
            this.changePeriod(-1);
        });
        
        document.getElementById('btn-next').addEventListener('click', () => {
            this.changePeriod(1);
        });
        
        // Delegación de eventos para botones de editar/eliminar
        document.getElementById('table-body').addEventListener('click', (e) => {
            if (e.target.closest('.btn-edit')) {
                const id = e.target.closest('.btn-edit').dataset.id;
                this.editEmployee(id);
            }
            
            if (e.target.closest('.btn-delete')) {
                const id = e.target.closest('.btn-delete').dataset.id;
                this.deleteEmployee(id);
            }
        });
        
        // Modal
        const modal = document.getElementById('edit-modal');
        document.querySelectorAll('.close-modal').forEach(btn => {
            btn.addEventListener('click', () => {
                modal.classList.remove('active');
            });
        });
        
        // Cerrar modal al hacer clic fuera
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('active');
            }
        });
        
        // Formulario empleado
        document.getElementById('employee-form').addEventListener('submit', (e) => {
            e.preventDefault();
            this.saveEmployeeForm();
        });
    }

    async saveAllChanges() {
        try {
            for (const employee of this.employees) {
                await this.db.saveEmployee(employee);
            }
            
            this.showSuccess('Todos los cambios guardados');
            this.updateLastSaveTime();
        } catch (error) {
            console.error('Error guardando cambios:', error);
            this.showError('Error guardando cambios');
        }
    }

    updateLastSaveTime() {
        const now = new Date();
        const timeStr = now.toLocaleTimeString('es-ES', { 
            hour: '2-digit', 
            minute: '2-digit' 
        });
        document.getElementById('last-save').textContent = 
            `Último guardado: ${timeStr}`;
    }

    async exportToExcel() {
        try {
            // Crear matriz de datos
            const data = [];
            
            // Encabezados
            const headers = ['ID', 'Nombre', 'Categoría', 'Tipo'];
            for (let i = 1; i <= this.totalDays; i++) {
                headers.push(`D${i}`);
            }
            data.push(headers);
            
            // Datos de empleados
            this.employees.forEach(emp => {
                const row = [
                    emp.id,
                    emp.name,
                    this.getCategoryLabel(emp.category),
                    this.getTypeLabel(emp.type),
                    ...emp.assignments
                ];
                data.push(row);
            });
            
            // Crear libro de trabajo
            const wb = XLSX.utils.book_new();
            const ws = XLSX.utils.aoa_to_sheet(data);
            
            // Ajustar anchos de columna
            const colWidths = [
                { wch: 10 }, // ID
                { wch: 20 }, // Nombre
                { wch: 15 }, // Categoría
                { wch: 12 }, // Tipo
                ...Array(this.totalDays).fill({ wch: 6 }) // Días
            ];
            ws['!cols'] = colWidths;
            
            // Agregar hoja al libro
            XLSX.utils.book_append_sheet(wb, ws, 'Horario');
            
            // Exportar
            const fecha = new Date().toISOString().split('T')[0];
            XLSX.writeFile(wb, `horario_${fecha}.xlsx`);
            
            this.showSuccess('Archivo Excel exportado');
        } catch (error) {
            console.error('Error exportando a Excel:', error);
            this.showError('Error exportando a Excel');
        }
    }

    async editEmployee(id) {
        const employee = this.employees.find(e => e.id === id);
        if (!employee) return;
        
        // Llenar formulario
        document.getElementById('emp-id').value = employee.id;
        document.getElementById('emp-name').value = employee.name;
        document.getElementById('emp-category').value = employee.category;
        document.getElementById('emp-type').value = employee.type;
        
        // Llenar asignaciones
        const container = document.getElementById('day-assignments');
        container.innerHTML = '';
        
        employee.assignments.forEach((assignment, index) => {
            const dayDiv = document.createElement('div');
            dayDiv.className = 'day-input';
            dayDiv.innerHTML = `
                <label>D${index + 1}</label>
                <input type="text" value="${assignment}" maxlength="2" 
                       data-day="${index}" class="day-value">
            `;
            container.appendChild(dayDiv);
        });
        
        // Mostrar modal
        document.getElementById('edit-modal').classList.add('active');
    }

    async saveEmployeeForm() {
        try {
            const id = document.getElementById('emp-id').value;
            const name = document.getElementById('emp-name').value;
            const category = document.getElementById('emp-category').value;
            const type = document.getElementById('emp-type').value;
            
            // Recoger asignaciones
            const assignments = [];
            document.querySelectorAll('.day-value').forEach(input => {
                assignments.push(input.value || '');
            });
            
            const employee = {
                id,
                name,
                category,
                type,
                assignments
            };
            
            // Guardar
            await this.db.saveEmployee(employee);
            
            // Actualizar en memoria
            const index = this.employees.findIndex(e => e.id === id);
            if (index !== -1) {
                this.employees[index] = employee;
            } else {
                this.employees.push(employee);
            }
            
            // Actualizar tabla
            this.renderTable();
            
            // Cerrar modal
            document.getElementById('edit-modal').classList.remove('active');
            
            this.showSuccess('Empleado guardado');
        } catch (error) {
            console.error('Error guardando empleado:', error);
            this.showError('Error guardando empleado');
        }
    }

    async deleteEmployee(id) {
        if (!confirm(`¿Eliminar empleado ${id}?`)) return;
        
        try {
            await this.db.deleteEmployee(id);
            
            // Eliminar de memoria
            this.employees = this.employees.filter(e => e.id !== id);
            
            // Actualizar tabla
            this.renderTable();
            
            this.showSuccess('Empleado eliminado');
        } catch (error) {
            console.error('Error eliminando empleado:', error);
            this.showError('Error eliminando empleado');
        }
    }

    showAddEmployeeModal() {
        // Limpiar formulario
        document.getElementById('employee-form').reset();
        document.getElementById('emp-id').value = '';
        
        // Generar nuevo ID
        const lastOp = this.employees
            .filter(e => e.id.startsWith('OP-'))
            .map(e => parseInt(e.id.split('-')[1]))
            .sort((a, b) => b - a)[0] || 22;
        
        document.getElementById('emp-id').value = `OP-${lastOp + 1}`;
        
        // Crear campos para días
        const container = document.getElementById('day-assignments');
        container.innerHTML = '';
        
        for (let i = 0; i < this.totalDays; i++) {
            const dayDiv = document.createElement('div');
            dayDiv.className = 'day-input';
            dayDiv.innerHTML = `
                <label>D${i + 1}</label>
                <input type="text" value="" maxlength="2" 
                       data-day="${i}" class="day-value">
            `;
            container.appendChild(dayDiv);
        }
        
        // Mostrar modal
        document.getElementById('edit-modal').classList.add('active');
    }

    filterTable(value, type) {
        const rows = document.querySelectorAll('#table-body tr');
        
        rows.forEach(row => {
            let show = true;
            
            if (value !== 'all') {
                if (type === 'category') {
                    const categoryCell = row.cells[2];
                    const category = categoryCell.textContent.toLowerCase();
                    show = category.includes(value);
                } else if (type === 'turn') {
                    // Verificar si tiene ese turno en algún día
                    const hasTurn = Array.from(row.cells)
                        .slice(4, 4 + this.totalDays)
                        .some(cell => cell.textContent === value);
                    show = hasTurn;
                }
            }
            
            row.style.display = show ? '' : 'none';
        });
    }

    changePeriod(direction) {
        this.currentPeriod += direction;
        
        // Limitar entre 1 y 3 (para 15 días, 3 períodos de 5 días)
        if (this.currentPeriod < 1) this.currentPeriod = 3;
        if (this.currentPeriod > 3) this.currentPeriod = 1;
        
        // Actualizar texto
        const startDay = (this.currentPeriod - 1) * 5 + 1;
        const endDay = startDay + 4;
        document.getElementById('current-period').textContent = 
            `Días ${startDay}-${endDay}`;
        
        // Aquí podrías implementar la navegación por períodos
        // mostrando solo los días del período actual
    }

    showSuccess(message) {
        this.showNotification(message, 'success');
    }

    showError(message) {
        this.showNotification(message, 'error');
    }

    showNotification(message, type) {
        // Crear notificación
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.innerHTML = `
            <i class="fas fa-${type === 'success' ? 'check' : 'exclamation'}-circle"></i>
            <span>${message}</span>
        `;
        
        // Estilos
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 1rem 1.5rem;
            background: ${type === 'success' ? '#70ad47' : '#c00000'};
            color: white;
            border-radius: 4px;
            display: flex;
            align-items: center;
            gap: 10px;
            z-index: 10000;
            animation: slideIn 0.3s ease;
        `;
        
        document.body.appendChild(notification);
        
        // Remover después de 3 segundos
        setTimeout(() => {
            notification.style.animation = 'slideOut 0.3s ease';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
            }, 300);
        }, 3000);
        
        // Agregar animaciones CSS si no existen
        if (!document.getElementById('notification-styles')) {
            const style = document.createElement('style');
            style.id = 'notification-styles';
            style.textContent = `
                @keyframes slideIn {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
                @keyframes slideOut {
                    from { transform: translateX(0); opacity: 1; }
                    to { transform: translateX(100%); opacity: 0; }
                }
            `;
            document.head.appendChild(style);
        }
    }

    async setupServiceWorker() {
        if ('serviceWorker' in navigator) {
            try {
                const registration = await navigator.serviceWorker.register('sw.js');
                console.log('Service Worker registrado:', registration);
                
                // Verificar actualizaciones
                registration.addEventListener('updatefound', () => {
                    const newWorker = registration.installing;
                    console.log('Nueva versión del Service Worker encontrada');
                    
                    newWorker.addEventListener('statechange', () => {
                        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                            // Nueva versión disponible
                            if (confirm('Hay una nueva versión disponible. ¿Recargar para actualizar?')) {
                                window.location.reload();
                            }
                        }
                    });
                });
            } catch (error) {
                console.error('Error registrando Service Worker:', error);
            }
        }
    }
}

// Inicializar la aplicación cuando se cargue la página
document.addEventListener('DOMContentLoaded', () => {
    window.scheduleApp = new ScheduleApp();
});