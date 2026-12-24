import { checkBotId } from "botid/server";

/** Si la petición la ha enviado un bot. */
export type BotCheck = () => Promise<boolean>;

type Verify = () => Promise<{ isBot: boolean }>;

// El nivel debe coincidir con el del navegador (`ui/features/tryouts/lib/bot-protection.ts`)
const verifyWithBotId: Verify = () => checkBotId({ advancedOptions: { checkLevel: "basic" } });

/**
 * Si BotID no responde, la solicitud pasa: quedan el campo trampa y el límite de envíos, y es
 * peor perder a una persona que quiere entrar en el club que dejar pasar un mensaje de spam.
 */
export function createBotCheck(verify: Verify = verifyWithBotId): BotCheck {
  return async () => {
    try {
      return (await verify()).isBot;
    } catch (error) {
      console.error("BotID could not check the request", error);
      return false;
    }
  };
}
