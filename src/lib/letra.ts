/*
 * "Letra más grande", para el que no llega a leer.
 *
 * El zoom del navegador existe, pero el que lo necesita casi nunca sabe
 * que existe, y en la app instalada no hay menu donde buscarlo. Se guarda
 * en el telefono y no en la cuenta: el que mas lo usa es el que entra
 * una vez, sin cuenta, a comprar un bono.
 */
export const CLAVE_LETRA = "letra";

/**
 * Corre en el <head>, antes del primer dibujado, por lo mismo que el
 * color de la rama: si la letra creciera despues, la pantalla se
 * correria justo cuando la persona ya esta por tocar algo.
 */
export const SCRIPT_LETRA = `try{if(localStorage.getItem("${CLAVE_LETRA}")==="grande")document.documentElement.dataset.letra="grande"}catch(e){}`;
