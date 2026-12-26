// What a conversation is made of. An answer is a list of blocks, and every block says where its content comes from.
export type Block = { t: 'say'; text: string };
