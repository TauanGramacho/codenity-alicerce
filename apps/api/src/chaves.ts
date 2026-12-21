import type { Alerta } from "@codenity/shared";

export const prefixoCliente = "app/cliente/";
export const prefixoContrato = "app/contrato/";
export const chaveCliente = (id: string) => prefixoCliente + id;
export const chaveContrato = (id: string) => prefixoContrato + id;
export const chaveNumero = (numero: string) => "app/contrato-numero/" + numero.trim().toUpperCase();
export const prefixoAditivo = (contrato: string) => "app/contrato-aditivo/" + contrato + "/";
export const chaveAditivo = (contrato: string, numero: number) => prefixoAditivo(contrato) + String(numero).padStart(3, "0");
export const prefixoReajuste = (contrato: string) => "app/contrato-reajuste/" + contrato + "/";
export const prefixoAnexo = (contrato: string) => "app/contrato-anexo/" + contrato + "/";
export const chaveAlerta = (contrato: string, a: Alerta) => "app/contrato-alerta/" + contrato + "/" + a.tipo + "/" + a.data + "/" + a.marco;
