/** Error esperable: el mensaje se le muestra tal cual al usuario. */
export class ErrorApp extends Error {
  constructor(status, mensaje, codigo) {
    super(mensaje);
    this.status = status;
    this.codigo = codigo;
  }
}
