import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Clean existing data
  await prisma.activity.deleteMany();
  await prisma.task.deleteMany();
  await prisma.list.deleteMany();
  await prisma.boardMember.deleteMany();
  await prisma.board.deleteMany();
  await prisma.user.deleteMany();

  // Create demo users
  const passwordHash = await bcrypt.hash('demo123', 10);

  const alice = await prisma.user.create({
    data: {
      email: 'alice@demo.com',
      name: 'Alice Johnson',
      passwordHash,
    },
  });

  const bob = await prisma.user.create({
    data: {
      email: 'bob@demo.com',
      name: 'Bob Smith',
      passwordHash,
    },
  });

  console.log('Created users: Alice and Bob');

  // Create a board owned by Alice
  const projectBoard = await prisma.board.create({
    data: {
      title: 'Project Alpha',
      ownerId: alice.id,
      members: {
        create: [
          { userId: alice.id, role: 'owner' },
          { userId: bob.id, role: 'member' },
        ],
      },
    },
  });

  // Create lists
  const todoList = await prisma.list.create({
    data: { title: 'To Do', position: 1, boardId: projectBoard.id },
  });
  const inProgressList = await prisma.list.create({
    data: { title: 'In Progress', position: 2, boardId: projectBoard.id },
  });
  const reviewList = await prisma.list.create({
    data: { title: 'Review', position: 3, boardId: projectBoard.id },
  });
  const doneList = await prisma.list.create({
    data: { title: 'Done', position: 4, boardId: projectBoard.id },
  });

  console.log('Created lists: To Do, In Progress, Review, Done');

  // Create tasks
  await prisma.task.createMany({
    data: [
      { title: 'Set up project repository', description: 'Initialize Git repo and create branch strategy', position: 1, listId: doneList.id, assigneeId: alice.id },
      { title: 'Design database schema', description: 'Create ER diagram and define all tables', position: 2, listId: doneList.id, assigneeId: alice.id },
      { title: 'Implement user authentication', description: 'JWT-based auth with signup and login', position: 1, listId: inProgressList.id, assigneeId: bob.id },
      { title: 'Build REST API endpoints', description: 'CRUD for boards, lists, and tasks', position: 2, listId: inProgressList.id, assigneeId: alice.id },
      { title: 'Set up WebSocket server', description: 'Socket.IO for real-time board updates', position: 1, listId: reviewList.id, assigneeId: bob.id },
      { title: 'Create frontend components', description: 'Build React components for Kanban board', position: 1, listId: todoList.id, assigneeId: null },
      { title: 'Implement drag and drop', description: 'Use @dnd-kit for task reordering', position: 2, listId: todoList.id, assigneeId: null },
      { title: 'Add search functionality', description: 'Full-text search on task titles and descriptions', position: 3, listId: todoList.id, assigneeId: bob.id },
      { title: 'Write unit tests', description: 'Test coverage for API routes and components', position: 4, listId: todoList.id, assigneeId: null },
      { title: 'Deploy to production', description: 'Set up CI/CD pipeline and deploy', position: 5, listId: todoList.id, assigneeId: alice.id, dueDate: new Date('2026-03-01') },
    ],
  });

  console.log('Created 10 sample tasks');

  // Create a second board owned by Bob
  const teamBoard = await prisma.board.create({
    data: {
      title: 'Team Standup',
      ownerId: bob.id,
      members: {
        create: [
          { userId: bob.id, role: 'owner' },
          { userId: alice.id, role: 'member' },
        ],
      },
    },
  });

  const backlogList = await prisma.list.create({
    data: { title: 'Backlog', position: 1, boardId: teamBoard.id },
  });
  const sprintList = await prisma.list.create({
    data: { title: 'Sprint', position: 2, boardId: teamBoard.id },
  });

  await prisma.task.createMany({
    data: [
      { title: 'Sprint planning', description: 'Plan tasks for next sprint', position: 1, listId: sprintList.id, assigneeId: bob.id },
      { title: 'Bug triage', description: 'Review and prioritize reported bugs', position: 1, listId: backlogList.id, assigneeId: alice.id },
      { title: 'Performance optimization', description: 'Profile and optimize slow queries', position: 2, listId: backlogList.id, assigneeId: null },
    ],
  });

  // Create some activity records
  await prisma.activity.createMany({
    data: [
      { action: 'created', entityType: 'board', entityId: projectBoard.id, metadata: { title: 'Project Alpha' }, userId: alice.id, boardId: projectBoard.id },
      { action: 'member_added', entityType: 'member', entityId: bob.id, metadata: { memberName: 'Bob Smith' }, userId: alice.id, boardId: projectBoard.id },
      { action: 'created', entityType: 'task', entityId: 'seed-task', metadata: { title: 'Set up project repository' }, userId: alice.id, boardId: projectBoard.id },
      { action: 'created', entityType: 'board', entityId: teamBoard.id, metadata: { title: 'Team Standup' }, userId: bob.id, boardId: teamBoard.id },
    ],
  });

  console.log('Created activity records');
  console.log('\n--- Seeding complete! ---');
  console.log('Demo credentials:');
  console.log('  alice@demo.com / demo123');
  console.log('  bob@demo.com / demo123');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
