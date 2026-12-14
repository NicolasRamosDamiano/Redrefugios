REDREFUGIOS - FOTOS DE PERFIL DE REFUGIOS

Contenido: módulos frontend modificados, schema.sql, init-db.js y guía de integración de server.js.

PASOS
1. Copia los archivos de la carpeta `hackaton` a la carpeta `js` de tu proyecto (sobrescribe los mismos archivos).
2. Copia `schema.sql`, `init-db.js` y `package.json` a la raíz del proyecto. Conserva tu `package-lock.json` actual por ahora.
3. Aplica los bloques indicados en `INTEGRAR_SERVER.txt` a tu server.js. No reemplaces el archivo completo: son inserciones y sustituciones puntuales.
4. En la terminal, dentro de la carpeta del proyecto, ejecuta `npm install`. Esto instalará AWS SDK y Multer y actualizará package-lock.json.
5. Configura en `.env` (no lo compartas): AWS_REGION=REGION_REAL_DE_TU_BUCKET y S3_BUCKET=NOMBRE_REAL_DEL_BUCKET. No uses valores de ejemplo; la región debe coincidir con tu bucket.
6. Ejecuta `npm run db` para agregar image_key a la base existente. Esta migración no elimina los datos.
7. Para probar localmente, configura credenciales AWS mediante un perfil local seguro o usa un rol de instancia en AWS. No pongas claves AWS en el frontend ni las subas a GitHub.
8. En EC2, asigna un IAM Role con permisos s3:PutObject, s3:GetObject y s3:DeleteObject solo para arn:aws:s3:::TU_BUCKET/shelters/*. Mantén el bucket privado: las imágenes se muestran mediante URLs firmadas que vencen en una hora.
11. Reinicia el servicio después de desplegar y prueba subir JPG, PNG y WebP menores a 5 MB.

NOTAS
- El CSS no se modifica; la interfaz usa estilos inline y clases existentes.
- La base almacena solamente la clave S3, no los bytes de la imagen.
- Solo el refugio autenticado puede cambiar su propia foto.
- La imagen anterior se elimina de S3 después de guardar la nueva referencia.
- `INTEGRAR_SERVER.txt` debe aplicarse antes de iniciar el backend actualizado.
