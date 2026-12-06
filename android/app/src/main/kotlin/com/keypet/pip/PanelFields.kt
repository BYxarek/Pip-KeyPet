package com.keypet.pip

import org.json.JSONObject

internal fun fieldsError(values: List<String>, limits: List<Int>): String? {
    values.forEachIndexed { index, value ->
        if (value.any { it == '|' || it.isISOControl() }) return "Уберите символ | или перенос строки из поля " + (index + 1)
        if (value.encodeToByteArray().size > limits[index]) return "Поле " + (index + 1) + " длиннее " + limits[index] + " байт"
    }
    return null
}

internal fun JSONObject.flag(key: String) = opt(key)?.toString() in setOf("true", "1")
