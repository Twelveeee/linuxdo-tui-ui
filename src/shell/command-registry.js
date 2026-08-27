export class CommandRegistry {
  constructor(contextFactory) {
    this.contextFactory = contextFactory;
    this.commands = new Map();
  }

  register(definition) {
    if (!definition?.name || typeof definition.execute !== "function") throw new TypeError("Invalid command");
    this.commands.set(definition.name, Object.freeze({ aliases: [], usage: `/${definition.name}`, ...definition }));
    for (const alias of definition.aliases || []) this.commands.set(alias, this.commands.get(definition.name));
    return this;
  }

  definitions() {
    return [...new Map([...this.commands.values()].map((item) => [item.name, item])).values()];
  }

  suggestions(line) {
    const prefix = String(line || "").replace(/^[:/]/, "").trimStart().split(/\s+/, 1)[0].toLowerCase();
    return this.definitions().filter((item) => !prefix || item.name.startsWith(prefix)).slice(0, 8);
  }

  parse(line) {
    const source = String(line || "").trim();
    if (source.length > 512) return { error: "Command is too long (512 characters maximum)" };
    if (!/^[:/]/.test(source)) return { error: "Commands start with / (: is also accepted)" };
    const body = source.slice(1).trim();
    if (!body) return { error: "Type a command · /help for commands" };
    const [name = "", ...args] = body.split(/\s+/);
    if (!/^[a-z][a-z-]{0,31}$/i.test(name)) return { error: `Invalid command: ${name}` };
    if (args.length > 64 || args.some((argument) => argument.length > 128)) {
      return { error: "Command arguments exceed the allowed length" };
    }
    return { name: name.toLowerCase(), args, rawArgs: body.slice(name.length).trim() };
  }

  execute(line) {
    const parsed = this.parse(line);
    if (parsed.error) return { status: "error", message: parsed.error };
    const command = this.commands.get(parsed.name);
    if (!command) return { status: "error", message: `Unknown command: /${parsed.name} · /help for commands` };
    try {
      return command.execute(this.contextFactory(), parsed.args, parsed.rawArgs)
        || { status: "success", message: `/${command.name} complete` };
    } catch (error) {
      return { status: "error", message: error?.message || `/${command.name} failed` };
    }
  }
}

export function createDefaultCommands(contextFactory) {
  const registry = new CommandRegistry(contextFactory);
  const arity = (usage, minimum, maximum, execute) => (ctx, args, rawArgs) => (
    args.length < minimum || args.length > maximum
      ? { status: "error", message: `Usage: ${usage}` }
      : execute(ctx, args, rawArgs)
  );
  const navigation = ["latest", "hot", "new", "unread", "top", "categories"];
  for (const name of navigation) registry.register({
    name, description: `Go to ${name} topics`, execute: arity(`/${name}`, 0, 0, (ctx) => ctx.navigator.go(name))
  });
  registry.register({
    name: "refresh", description: "Merge new data into the current view",
    execute: arity("/refresh", 0, 0, (ctx) => ctx.refresh())
  });
  registry.register({
    name: "tag", usage: "/tag <name>", description: "Open a tag",
    execute: arity("/tag <name>", 1, 1, (ctx, args) => ctx.navigator.tag(args[0]))
  });
  registry.register({
    name: "search", usage: "/search <query>", description: "Open native search",
    execute: (ctx, _args, rawArgs) => ctx.search(rawArgs)
  });
  registry.register({ name: "open", description: "Open selected item", execute: arity("/open", 0, 0, (ctx) => ctx.open()) });
  registry.register({
    name: "reply", usage: "/reply [post]", description: "Reply using native composer",
    execute: arity("/reply [post]", 0, 1, (ctx, args) => ctx.reply(args[0]))
  });
  registry.register({ name: "back", description: "Go back", execute: arity("/back", 0, 0, (ctx) => ctx.navigator.back()) });
  registry.register({ name: "forward", description: "Go forward", execute: arity("/forward", 0, 0, (ctx) => ctx.navigator.forward()) });
  registry.register({
    name: "theme", usage: "/theme [codex|amber|paper|follow]", description: "Switch appearance",
    execute: arity("/theme [codex|amber|paper|follow]", 0, 1, (ctx, args) => ctx.theme(args[0]))
  });
  registry.register({
    name: "density", usage: "/density [compact|comfortable]", description: "Set row density",
    execute: arity("/density <compact|comfortable>", 1, 1, (ctx, args) => ctx.preference("density", args[0]))
  });
  registry.register({
    name: "media", usage: "/media [inline|focus|links]", description: "Set media display",
    execute: arity("/media <inline|focus|links>", 1, 1, (ctx, args) => ctx.preference("mediaMode", args[0]))
  });
  registry.register({ name: "native", description: "Use native content layout", execute: arity("/native", 0, 0, (ctx) => ctx.preference("contentMode", "native")) });
  registry.register({ name: "tui", description: "Use TUI content layout", execute: arity("/tui", 0, 0, (ctx) => ctx.preference("contentMode", "tui")) });
  registry.register({ name: "help", description: "Show keyboard and command help", execute: arity("/help", 0, 0, (ctx) => ctx.help()) });
  return registry;
}
