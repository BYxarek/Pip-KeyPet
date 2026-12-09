use super::*;

const NEEDS: [&str; 5] = ["Еда", "Энергия", "Веселье", "Внимание", "Прогулка"];
const COMMANDS: [(&str, &str); 12] = [
    ("meet", "Знакомство"),
    ("feed", "Покормить"),
    ("play", "Поиграть"),
    ("sleep", "Усыпить"),
    ("wake", "Разбудить"),
    ("rare", "Редкая карточка"),
    ("game 0", "Победа"),
    ("game 1", "Проигрыш"),
    ("game 2", "Рекорд"),
    ("btn 0", "Верхняя кнопка"),
    ("btn 1", "Нижняя кнопка"),
    ("home", "На главный экран"),
];
const APPS: [(&str, &str); 21] = [
    ("clock", "Часы"),
    ("care", "Пип"),
    ("qr", "Quick QR"),
    ("badge", "Бейдж"),
    ("timer", "Таймер"),
    ("stopwatch", "Секундомер"),
    ("games", "Игры"),
    ("style", "Стиль"),
    ("notify", "Уведомления"),
    ("music", "Музыка"),
    ("camera", "Камера"),
    ("recorder", "Диктофон"),
    ("bt", "Bluetooth"),
    ("ball", "Шарик"),
    ("xo", "Крестики-нолики"),
    ("eight", "Шар-восьмёрка"),
    ("coin", "Монетка"),
    ("dice", "Кубик"),
    ("maze", "Лабиринт"),
    ("fruit", "Фруктовая рулетка"),
    ("wheel", "Красное / чёрное"),
];

fn diagnostic(command: impl Into<V>) -> V {
    json!({"action":"diagnostic","command":command.into()})
}

fn float(v: &V, fallback: f64) -> f64 {
    v.as_f64()
        .or_else(|| v.as_str()?.parse::<f64>().ok())
        .filter(|v| v.is_finite())
        .unwrap_or(fallback)
}

pub(super) fn page(s: &V, local: &V) -> Vec<V> {
    let linked = flag(&s["linked"]);
    let enabled = linked && !pending(s);
    let mut battery = vec![
        button("Прочитать журнал", act("loadBattery"), enabled),
        confirm(
            "Очистить журнал",
            "Очистить журнал батареи?",
            "Записи о заряде будут удалены из памяти брелока.",
            act("clearBattery"),
            enabled,
        ),
    ];
    if flag(&s["hasCsv"]) {
        battery.insert(1, primary("Сохранить CSV", act("exportCsv"), true));
    }
    let mut sections = vec![section("Батарея", "", battery)];
    let t = &s["telemetry"];
    let mut stats = vec![
        button(
            "Обновить данные диагностики",
            act("loadDiagnostics"),
            enabled,
        ),
        button("Каркас глаз", diagnostic("dev 1"), enabled),
        button("Убрать каркас", diagnostic("dev 0"), enabled),
    ];
    if t.is_object() {
        let value = |key: &str| {
            if t[key].is_null() {
                "—".into()
            } else {
                t[key]
                    .as_str()
                    .map(str::to_owned)
                    .unwrap_or_else(|| t[key].to_string())
            }
        };
        let causes = [
            "Сон",
            "Редкая карточка",
            "Состояние тела",
            "Недавнее событие",
            "Потребности",
            "Время суток",
            "Ситуация",
            "Настрой дня",
        ];
        stats.insert(0, text(format!("Экран · {}\nШаги · {}\nКадр · {} мс\nМикрофон · {} дБ\nНастроение · {}\nРеакция · {}\nПричина · {}",
            value("scr"), value("st"), value("fms"), value("db"), value("m"), value("r"),
            causes.get(number(&t["why"][0], -1) as usize).unwrap_or(&"—"))));
    }
    sections.push(section(
        "Состояние Пипа",
        if linked {
            ""
        } else {
            "Подключите Пипа по Bluetooth."
        },
        stats,
    ));
    if !linked {
        return sections;
    }

    let mut history = vec![button("Загрузить историю", act("loadHistory"), enabled)];
    let points: Vec<_> = rows(&s["history"])
        .filter_map(|line| {
            let row: Vec<f64> = line
                .as_str()?
                .split_whitespace()
                .map(str::parse)
                .collect::<Result<_, _>>()
                .ok()?;
            (row.len() >= 11 && row.iter().all(|v| v.is_finite())).then(|| {
                [
                    row[0],
                    row[2] / 255.0,
                    row[3] / 255.0,
                    row[4] / 255.0,
                    row[5] / 255.0,
                    row[6] / 255.0,
                    (row[8] / 100.0 + 1.0) / 2.0,
                ]
            })
        })
        .collect();
    if !points.is_empty() {
        history.push(
            json!({"kind":"chart","label":"График истории настроения","points":points,
            "legend":["Еда","Энергия","Веселье","Внимание","Прогулка","Валентность"],
            "colors":["#D16648","#369F78","#528FCA","#CE6597","#BE842D","#9277C8"]}),
        );
        history.push(text(format!("Записей · {}", points.len())));
    }
    sections.push(section("История", "", history));

    let moods: Vec<_> = rows(&s["moods"]).collect();
    let mood_options: Vec<_> = moods
        .iter()
        .map(|m| json!({"value":m[0],"label":m[1]}))
        .collect();
    let selected = number(&local["emotion"], -1);
    let mode = string(&local["mode"], "pin");
    let picked = &local["selected"];
    let mut emotion = vec![
        choice(
            "Эмоция",
            json!(selected),
            mood_options,
            json!({"action":"local","id":"emotion","search":true}),
            enabled && !moods.is_empty(),
        ),
        primary(
            "Вызвать эмоцию на 3 секунды",
            diagnostic(format!("react {selected} 3")),
            enabled && moods.iter().any(|m| m[0] == selected),
        ),
        button("Автоматический режим", diagnostic("auto"), enabled),
        choice(
            "Действие при выборе",
            json!(mode),
            options(&[
                ("pin", "Закрепить"),
                ("react", "Реакция"),
                ("pick", "Добавить в показ"),
            ]),
            json!({"action":"local","id":"mode"}),
            enabled,
        ),
    ];
    let mood_items: Vec<_> = moods
        .iter()
        .map(|m| {
            let id = number(&m[0], -1);
            let event = match mode {
                "react" => diagnostic(format!("react {id} 3")),
                "pick" => json!({"action":"pick", "id":id}),
                _ => diagnostic(format!("mood {id}")),
            };
            let mut item = button(m[1].clone(), event, enabled);
            item["primary"] =
                json!(rows(picked).any(|p| *p == id) || (mode == "pin" && t["mi"] == id));
            item
        })
        .collect();
    emotion.push(json!({"kind":"expand","label":"Список эмоций","items":mood_items}));
    emotion.push(input(
        "seconds",
        "Секунд на эмоцию",
        &json!("3"),
        "number",
        enabled,
    ));
    for (label, selection) in [
        ("Показать все", V::Null),
        ("Показать выбранные", picked.clone()),
    ] {
        emotion.push(button(label, json!({"action":"diagnostic","demo":true,"moods":selection,"seconds":field("seconds",json!("3"))}),
            enabled && (label == "Показать все" || rows(picked).next().is_some())));
    }
    emotion.push(button("Остановить показ", diagnostic("demo 0"), enabled));
    sections.push(section("Эмоции и показ", "", emotion));

    let mut tools: Vec<_> = COMMANDS
        .iter()
        .map(|(command, label)| button(*label, diagnostic(*command), enabled))
        .collect();
    if let Some(features) = t["feat"].as_u64() {
        for (i, label) in [
            "Тряска",
            "Дыхание",
            "Сон экраном вниз",
            "Голос",
            "Зарядка кормит",
            "Время идёт",
            "Громкий звук",
        ]
        .iter()
        .enumerate()
        {
            let on = features >> i & 1 == 1;
            tools.push(toggle(
                label,
                on,
                diagnostic(format!("feat {i} {}", u8::from(!on))),
                enabled,
            ));
        }
    }
    tools.insert(
        0,
        choice(
            "Открыть на Пипе",
            V::Null,
            options(&APPS),
            json!({"action":"diagnostic","choicePrefix":"open"}),
            enabled,
        ),
    );
    sections.push(section("Команды для съёмки", "", tools));

    let slider = |label: &str, min: f64, max: f64, value: &V, prefix: String| {
        json!({"kind":"slider","label":label,"min":min,"max":max,"value":float(value, (min + max)/2.0).clamp(min,max),
            "steps":199,"enabled":enabled,"event":{"action":"diagnostic","commandPrefix":prefix}})
    };
    let mut sliders: Vec<_> = NEEDS
        .iter()
        .enumerate()
        .map(|(i, label)| slider(label, 0.0, 1.0, &t["n"][i], format!("need {i}")))
        .collect();
    sliders.push(slider("Настрой дня", -1.0, 1.0, &t["day"], "day".into()));
    sliders.push(slider("Раздражение", 0.0, 5.0, &t["an"], "annoy".into()));
    sliders.extend(rows(&s["tune"]["urges"]).enumerate().map(|(i, row)| {
        let name = NEEDS
            .get(number(&row[0], -1) as usize)
            .unwrap_or(&"Потребность");
        slider(
            &format!("Порог · {name}"),
            0.02,
            0.6,
            &row[1],
            format!("urge {i}"),
        )
    }));
    sliders.extend(rows(&s["knobs"]).filter_map(|row| {
        let name = row[0].as_str()?;
        let (min, max) = (float(&row[2], 0.0), float(&row[3], 0.0));
        (min < max).then(|| slider(name, min, max, &row[1], format!("set {name}")))
    }));
    sections.push(section(
        "Регулировки",
        "",
        vec![json!({"kind":"expand","label":"Показать регулировки","items":sliders})],
    ));
    sections
}
