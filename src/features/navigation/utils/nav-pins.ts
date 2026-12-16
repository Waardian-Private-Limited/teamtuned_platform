import type { NavNode } from '../types/nav.model';

/** Stored pin key: a page by its href, a category by its group id. */
export function pinKey(node: NavNode): string {
  return node.kind === 'link' ? node.href : `group:${node.id}`;
}

/** Every page and category in the tree, keyed by pin key. */
export function nodesByPinKey(nodes: NavNode[], into = new Map<string, NavNode>()): Map<string, NavNode> {
  for (const node of nodes) {
    into.set(pinKey(node), node);
    if (node.kind === 'group') nodesByPinKey(node.children, into);
  }
  return into;
}
