/** Erro pensado para o usuário: a mensagem vai direto para o assistente. */
export class UserFacingError extends Error {
  constructor(
    message: string,
    readonly code: string = "erro",
  ) {
    super(message);
    this.name = "UserFacingError";
  }
}

export class ProviderError extends Error {
  constructor(
    readonly provider: string,
    readonly status: number,
    message: string,
  ) {
    super(`${provider} respondeu ${status}: ${message}`);
    this.name = "ProviderError";
  }
}
