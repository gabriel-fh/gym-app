import { act, fireEvent, render } from '@testing-library/react-native';

import { DietShopping } from './diet-shopping';
import { DietToday } from './diet-today';
import { DietWeek } from './diet-week';
import { foods, plan } from './fixture';
import { HardDay } from './hard-day';
import { menuWeek, type Meal, type ShoppingLog } from './model';
import { writeHardDay, writeShopping } from './persist';
import { scheduleOf } from './routine';
import { askIdea, patchMeal } from './idea';
import { takeDishPhoto } from './own-photo';
import { withPictures } from './photos';
import { Recipe } from './recipe-sheet';
import { ShoppingNotice } from './shopping-notice';
import type { Diet } from './use-diet';

jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const motion = { duration: () => motion, reduceMotion: () => motion };
  return {
    __esModule: true,
    default: { View },
    FadeIn: motion,
    LinearTransition: motion,
    ReduceMotion: { System: 'system' },
    LayoutAnimationConfig: ({ children }: { children: unknown }) => children,
    useReducedMotion: () => false,
  };
});
jest.mock('./diet-sheet', () => ({ DietSheet: () => null }));
jest.mock('./own-photo', () => ({ takeDishPhoto: jest.fn() }));
jest.mock('./idea', () => ({ askIdea: jest.fn(), patchMeal: jest.fn() }));
jest.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({}) }));
jest.mock('./persist', () => ({
  writeShopping: jest.fn(),
  writeHardDay: jest.fn(),
}));
jest.mock('@/components/ui/reacticx/atoms/pressable', () => ({
  Pressable: jest.requireActual('react-native').Pressable,
}));
jest.mock('expo-router', () => ({
  DarkTheme: { colors: {} },
  DefaultTheme: { colors: {} },
  router: { push: jest.fn() },
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/storage', () => ({ appStorage: {}, readJson: () => null, writeJson: () => {} }));
let mockNet: { isConnected: boolean } = { isConnected: false };
jest.mock('@react-native-community/netinfo', () => ({ useNetInfo: () => mockNet }));

const diet: Diet = {
  phases: [],
  plans: [plan],
  foods,
  mealLogs: [],
  shoppingLogs: [],
  reminders: [],
  habits: [],
  habitLogs: [],
  hardDays: [],
  checkins: [],
  readAt: 0,
};

const at = (time: string) => jest.useFakeTimers({ now: new Date(time) });
const noop = () => {};

afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

const onMark = jest.fn();
const onMeal = jest.fn();
const today = (date: string, over: Partial<Diet> = {}, fresh: string | null = null) => (
  <DietToday
    diet={{ ...diet, ...over }}
    plan={plan}
    schedule={scheduleOf(plan, [])}
    training={{ kind: 'workout', workoutId: 'a', code: 'A', done: false }}
    today={date}
    fresh={fresh}
    onMark={onMark}
    onFood={noop}
    onMeal={onMeal}
    onWorkout={noop}
  />
);

describe('Hoje', () => {
  it('has only the dinner on 22/12, with how much of each food, and marks it', async () => {
    at('2026-12-22T19:00:00');
    const screen = await render(today('2026-12-22'));

    expect(screen.getAllByText('Ver receita')).toHaveLength(1);
    expect(screen.getByText('Ovos cozidos com batata-doce')).toBeTruthy();
    expect(screen.getByText('3 ovos')).toBeTruthy();
    expect(screen.getByText('250 g')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByText('Já comi'));
    });
    expect(onMark).toHaveBeenCalledWith(expect.objectContaining({ id: '2-dinner' }), true);
  });

  it('puts four meals on a whole day and only one of them forward', async () => {
    at('2026-12-23T12:00:00');
    const screen = await render(today('2026-12-23'));

    expect(screen.getAllByText('Já comi')).toHaveLength(1);
    expect(screen.getAllByText('Ver receita')).toHaveLength(1);

    await act(async () => {
      fireEvent.press(screen.getByLabelText(/^19:30, Jantar\./));
    });
    expect(onMeal).toHaveBeenCalledWith(expect.objectContaining({ slot: 'dinner' }));
  });

  it('puts the routine between the meals', async () => {
    at('2026-12-23T12:00:00');
    const screen = await render(today('2026-12-23'));

    expect(screen.getByText('Treino A')).toBeTruthy();
    expect(screen.getByText('Caminhada, 20 minutos')).toBeTruthy();
  });

  it('turns a meal just eaten into a line with the way back, and later into its name', async () => {
    at('2026-12-22T21:00:00');
    const log = { mealId: '2-dinner', date: '2026-12-22', done: true };
    const screen = await render(today('2026-12-22', { mealLogs: [log] }, '2-dinner'));

    expect(screen.queryByText('Já comi')).toBeNull();
    await act(async () => {
      fireEvent.press(screen.getByText('Desfazer'));
    });
    expect(onMark).toHaveBeenCalledWith(expect.objectContaining({ id: '2-dinner' }), false);

    await screen.rerender(today('2026-12-22', { mealLogs: [log] }));
    expect(screen.queryByText('Desfazer')).toBeNull();
    expect(screen.getByText('Jantar, ovos cozidos com batata-doce')).toBeTruthy();
  });
});

it('Semana opens a day on its four meals', async () => {
  const dates = menuWeek('2026-12-22');
  const screen = await render(
    <DietWeek
      dates={dates}
      today="2026-12-22"
      foods={foods}
      planFor={() => plan}
      training={
        new Map([['2026-12-23', { kind: 'workout', workoutId: 'a', code: 'A', done: false }]])
      }
      hard={[]}
      onRecipe={noop}
    />,
  );

  expect(screen.getByText('Domingo, 20/12')).toBeTruthy();
  expect(screen.getByText('Sábado, 26/12')).toBeTruthy();
  expect(screen.getAllByText('O plano começa em 22/12.')).toHaveLength(1);
  // The letter on the tile says it on screen; the words are for whoever hears it.
  expect(screen.queryByText(/Treino A/)).toBeNull();
  expect(screen.getByLabelText(/^Quarta, 23\/12\. Treino A\. 12:30, /)).toBeTruthy();
  expect(screen.queryByText('06:30')).toBeNull();

  await act(async () => {
    fireEvent.press(screen.getByText('Quarta, 23/12'));
  });
  // Breakfast and snack are only on the open day; the others still sum up their two.
  for (const time of ['06:30', '16:00']) {
    expect(screen.getByText(time)).toBeTruthy();
  }

  await act(async () => {
    fireEvent.press(screen.getByText('Quinta, 24/12'));
  });
  expect(screen.getAllByText('06:30')).toHaveLength(2);
});

describe('Compras', () => {
  const shopping = (date: string, logs: ShoppingLog[] = []) => (
    <DietShopping userId="me" plan={plan} logs={logs} today={date} />
  );

  it('opens on the first purchase and marks an item with the price typed', async () => {
    const screen = await render(shopping('2026-12-22'));

    expect(screen.getByText('Primeira compra')).toBeTruthy();
    expect(screen.getAllByRole('checkbox')).toHaveLength(11);
    expect(screen.getByText('R$ 90,00')).toBeTruthy();

    await act(async () => {
      fireEvent.changeText(screen.getByLabelText('Preço pago: Ovos'), '23,90');
    });
    expect(writeShopping).toHaveBeenLastCalledWith('me', [
      { itemId: 'Ovos', weekStart: '2026-12-19', checked: true, leftover: null, paid: 23.9 },
    ]);
  });

  const logged = () => (writeShopping as jest.Mock).mock.calls.flatMap(([, logs]) => logs);
  const names = (screen: Awaited<ReturnType<typeof render>>) =>
    screen.getAllByRole('checkbox').map((box) => box.props.accessibilityLabel);

  it('keeps a marked row under the finger before it goes down to what was bought', async () => {
    at('2026-12-22T10:00:00');
    const screen = await render(shopping('2026-12-22'));
    const before = names(screen);
    const first = before[0].replace('Comprado: ', '');
    expect(screen.queryByText('Comprado')).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByText(first));
    });
    expect(logged()).toEqual([expect.objectContaining({ itemId: first, checked: true })]);

    await screen.rerender(shopping('2026-12-22', logged()));
    await act(async () => jest.advanceTimersByTime(500));
    expect(names(screen)).toEqual(before);

    await act(async () => jest.advanceTimersByTime(200));
    expect(names(screen)).toEqual([...before.slice(1), before[0]]);
    expect(screen.getByText('Comprado')).toBeTruthy();

    // Aimed at the row that just left, this tap lands on the one that took its place.
    await act(async () => {
      fireEvent.press(screen.getByLabelText(before[1]));
    });
    expect(logged()).toHaveLength(1);

    await act(async () => jest.advanceTimersByTime(400));
    await act(async () => {
      fireEvent.press(screen.getByLabelText(before[1]));
    });
    expect(logged()).toHaveLength(2);
  });

  it('holds the row while its price is being typed', async () => {
    at('2026-12-22T10:00:00');
    const screen = await render(shopping('2026-12-22'));
    const before = names(screen);
    const eggs = () => screen.getByLabelText('Preço pago: Ovos');

    await act(async () => {
      fireEvent(eggs(), 'focus');
    });
    await act(async () => {
      fireEvent.changeText(eggs(), '23,90');
    });
    await screen.rerender(shopping('2026-12-22', logged()));
    await act(async () => jest.advanceTimersByTime(3000));
    expect(names(screen)).toEqual(before);
    expect(eggs().props.value).toBe('23,90');

    await act(async () => {
      fireEvent(eggs(), 'blur');
    });
    await act(async () => jest.advanceTimersByTime(700));
    expect(names(screen).at(-1)).toBe('Comprado: Ovos');
    expect(eggs().props.value).toBe('R$ 23,90');
  });

  it('asks what was left before the list of a Saturday', async () => {
    const screen = await render(shopping('2026-12-26'));
    expect(screen.getByText('O que sobrou?')).toBeTruthy();

    await act(async () => {
      fireEvent.press(screen.getByLabelText('Feijão, Tem tudo'));
    });
    await act(async () => {
      fireEvent.press(screen.getByText('Montar a lista'));
    });

    const written = (writeShopping as jest.Mock).mock.calls[0][1] as ShoppingLog[];
    expect(written).toHaveLength(11);
    expect(written.find((log) => log.itemId === 'Feijão')?.leftover).toBe(1);

    await screen.rerender(shopping('2026-12-26', written));
    expect(screen.getAllByRole('checkbox')).toHaveLength(10);
  });

  it('comes to R$ 114 with nothing left at home', async () => {
    const screen = await render(shopping('2026-12-29'));
    expect(screen.getByText('R$ 114,00')).toBeTruthy();
  });

  it('is announced on the shopping day alone', async () => {
    const notice = (date: string) => (
      <ShoppingNotice plan={plan} logs={[]} today={date} onPress={noop} />
    );
    const screen = await render(notice('2026-12-26'));
    expect(screen.getByText('Dia de compras')).toBeTruthy();
    await screen.rerender(notice('2026-12-27'));
    expect(screen.toJSON()).toBeNull();
  });
});

it('Dia difícil asks for three things, says where the workout went and can be left', async () => {
  const day = { date: '2026-12-23', done: ['eat' as const], cancelledAt: null };
  const screen = await render(<HardDay userId="me" day={day} today="2026-12-23" moved="A" />);

  expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  expect(
    screen.getByText(/O dia já conta como cumprido\. O treino A fica para amanhã\./),
  ).toBeTruthy();
  expect(screen.getByText('Ligar para o 188')).toBeTruthy();

  await act(async () => {
    fireEvent.press(screen.getByLabelText('Tomar um banho'));
  });
  expect(writeHardDay).toHaveBeenLastCalledWith('me', {
    date: '2026-12-23',
    done: ['eat', 'shower'],
    cancelledAt: null,
  });

  await act(async () => {
    fireEvent.press(screen.getByText('Voltar ao plano do dia'));
  });
  expect(writeHardDay).toHaveBeenLastCalledWith('me', {
    date: '2026-12-23',
    done: ['eat'],
    cancelledAt: expect.any(String),
  });
});

const recipe = (meal: Meal, day: { done: boolean; onMark: () => void } | null = null) => (
  <Recipe userId="me" meal={meal} foods={foods} cooked={plan.cooked} day={day} onClose={noop} />
);

describe('Receita', () => {
  const meal = plan.meals.find((row) => row.id === '2-dinner')!;
  const idea = { steps: ['Amasse a batata-doce.'], minutes: 15, at: '2026-12-22T19:00:00Z' };

  it('keeps the saved recipe on screen when the idea fails', async () => {
    (askIdea as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    mockNet = { isConnected: true };
    const screen = await render(recipe(meal));

    await act(async () => {
      fireEvent.press(screen.getByText('Outra ideia'));
    });
    expect(screen.getByText(meal.recipe[0])).toBeTruthy();
    expect(screen.getByText(/A receita salva continua valendo/)).toBeTruthy();
    expect(patchMeal).not.toHaveBeenCalled();
  });

  it('opens without signal and asks for nothing', async () => {
    mockNet = { isConnected: false };
    const screen = await render(recipe(meal));

    expect(screen.getByText(meal.recipe[0])).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByText('Outra ideia'));
    });
    expect(askIdea).not.toHaveBeenCalled();
  });

  it('shows the last idea beside the recipe', async () => {
    const screen = await render(recipe({ ...meal, idea }));
    await act(async () => {
      fireEvent.press(screen.getAllByText('Outra ideia')[0]);
    });
    expect(screen.getByText('Amasse a batata-doce.')).toBeTruthy();
    expect(screen.getByText('Preparo: 15 minutos')).toBeTruthy();
  });
});

describe('the sheet of a meal of today', () => {
  const dinner = plan.meals.find((row) => row.id === '2-dinner')!;

  it('says why it is there, weighs only what it has and marks it', async () => {
    const mark = jest.fn();
    const screen = await render(recipe(dinner, { done: false, onMark: mark }));

    expect(screen.getByText(dinner.why)).toBeTruthy();
    expect(screen.getByText(/^105 g de arroz cru/)).toBeTruthy();
    expect(screen.queryByText(/de frango cru/)).toBeNull();

    await act(async () => {
      fireEvent.press(screen.getByText('Já comi'));
    });
    expect(mark).toHaveBeenCalledWith(true);
  });

  it('offers no mark and no photo on another day', async () => {
    const screen = await render(recipe(dinner));
    expect(screen.queryByText('Já comi')).toBeNull();
    expect(screen.queryByText('Tirar foto do prato')).toBeNull();
  });

  it('turns my photo into the picture of the meal', async () => {
    (takeDishPhoto as jest.Mock).mockResolvedValueOnce({
      status: 'done',
      path: 'user-photos:me/x',
    });
    const screen = await render(recipe(dinner, { done: false, onMark: noop }));

    await act(async () => {
      fireEvent.press(screen.getByLabelText('Tirar foto do prato'));
    });
    expect(patchMeal).toHaveBeenCalledWith({}, 'me', '2-dinner', { imagePath: 'user-photos:me/x' });
  });
});

it('the strip of the week leaves out what has no picture', () => {
  const meal = plan.meals.find((row) => row.id === '2-dinner')!;
  expect(withPictures(meal, foods)).toBeNull();

  const [slug] = meal.items[0].foods;
  const some = foods.map((food) => (food.slug === slug ? { ...food, imagePath: 'a.webp' } : food));
  expect(withPictures(meal, some)?.items.map((item) => item.text)).toEqual([meal.items[0].text]);
});
