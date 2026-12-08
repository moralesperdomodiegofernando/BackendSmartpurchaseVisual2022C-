# Smart Purchase – Frontend

React 18 · Vite 6 · Tailwind 4 · Axios · React Router 7 · Sonner · Recharts · tema Shadcn (`default_shadcn_theme.css`).

## Arranque (Visual Studio Code)
```bash
npm install
npm run dev        # http://localhost:5173  (el puerto es fijo: el CORS del backend sólo permite ese origen)
npm run typecheck  # verificación de tipos
npm run build
```
Antes: levantar el backend (`Smartpurchase`) con el perfil **http** (`http://localhost:5225`). Si usas el perfil *https*, cambia `VITE_API_URL=https://localhost:7108/api` en `.env`
(y confía el certificado de desarrollo: `dotnet dev-certs https --trust`). Con el perfil https y URL http, `UseHttpsRedirection` redirige el preflight y el navegador lo bloquea.

## Configuración (`.env`, ver `.env.example`)
| Variable | Uso |
|---|---|
| `VITE_API_URL` | Base de la API, p. ej. `http://localhost:5225/api` |
| `VITE_COMPANY_*` | Valores iniciales de la empresa en los impresos; se pueden editar en Ajustes → Empresa y se guardan en este navegador |
| `VITE_FRONTEND_WRITES_KARDEX` | `false` = los procedimientos almacenados mueven el stock; `true` = el frontend registra los movimientos de Kardex |

## ⚠️ Prueba obligatoria de 2 minutos (define `VITE_FRONTEND_WRITES_KARDEX`)
Antes de cambiar `VITE_FRONTEND_WRITES_KARDEX`, confirma si `sp_RegistrarVentaDetalle`, `sp_RegistrarDevolucion` o `sp_ActualizarOrdenCompra` modifican `Productos.StockActual` y escriben en el Kardex.
1. Anota el stock de un producto (Inventario → Existencias).
2. Factura 1 unidad (Ventas → Nueva venta).
3. Recarga Inventario: ¿bajó el stock y aparece una *Salida* en «Movimientos»?
   - **Sí** → deja `VITE_FRONTEND_WRITES_KARDEX=false`.
   - **No** → pon `true`. (Si lo pones en `true` y los SP ya lo hacen, el stock se descuenta dos veces.)

   Las devoluciones de compra registran el movimiento de salida en el backend junto con la devolución; no dependen de esa variable.

   ## Facturas y devoluciones de compra
   Para habilitar el nuevo registro de facturas de compra y devoluciones a proveedor, ejecuta una vez el script `BACKEN/Smartpurchase/Database/20261204_CreateFacturasCompraYDevoluciones.sql` en la base de datos configurada para el backend. En **Compras / Orden de compra** se registran las facturas de proveedor; en **Devoluciones** se selecciona la factura y los productos/cantidades por devolver. Las rutas y permisos de los módulos existentes se conservan.

## Módulos y permisos
`ModuloID` guardado en `UsuarioPermisos`: `cotizaciones, ventas, devoluciones, compras, kardex, catalogos, terceros, tesoreria, ajustes` (el Dashboard es siempre visible). Los usuarios cuyo rol contenga «admin» ven todo.

## Impresión
Cada documento abre una vista previa con **Imprimir / Guardar PDF** (`@media print`, `src/styles/print.css`): Factura/Comprobante, Cotización, Orden de compra, Devolución y Cierre/Arqueo de caja.

## Cómo se guarda el descuento sin cambiar la BD
Los modelos no tienen campo de descuento. Se guarda `precioUnitario` = precio de lista y `subtotal` = base gravable de la línea (bruto − descuento); `total` = base + IVA. Al leer: `descuento = cantidad × precio − subtotal` (`src/lib/totals.ts`).
En Órdenes de compra, `totalLinea` incluye IVA y la tarifa se toma del impuesto **actual** del producto.

## Estructura
```
src/services/   api.ts (axios + errores globales) · endpoints.ts (un objeto por controlador)
src/auth/       AuthContext (sesión, permisos, guards) · modules.ts
src/lib/        totals.ts (cálculos) · docs.ts (modelo → impreso) · format.ts · consecutivo.ts
src/pages/      una pantalla por módulo
src/components/ common (DataTable, CrudSection, LineItemsEditor…) · print (plantillas)
```
`src/app/components/ui/` conserva la librería Shadcn original (no se usa en las pantallas nuevas, queda disponible).
