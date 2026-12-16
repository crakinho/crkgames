/**
 * Key events a menu already acted on. Phaser's keyboard queue can hand the same browser event to a
 * scene more than once (seen with an arrow and Enter pressed in quick succession: the focus moved
 * twice more and a different button was pressed), so menus act on each event once. The match's own
 * keyboard also skips the keys a menu over the paused match used.
 */
export const handledKeys = new WeakSet<KeyboardEvent>()
