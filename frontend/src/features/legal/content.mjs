// Textos legales públicos de J&J GYM: Términos y condiciones (/terminos) y
// Política de tratamiento de datos personales (/privacidad).
//
// Los datos del responsable se completan aquí, en un solo lugar. Mientras un
// campo sea null, la página muestra «[Por completar: …]» para que no se
// publique con un dato inventado.
export const RESPONSABLE = {
  nombre: null, // Razón social o nombre del titular del servicio
  identificacion: null, // NIT o documento de identidad
  domicilio: "Medellín, Colombia",
  correo: null, // Correo para consultas, reclamos y solicitudes sobre datos
};

// Fecha de la última actualización (AAAA-MM-DD). Cámbiala con cada revisión.
export const ACTUALIZADO = "2026-12-01";

export const ENLACES_LEGALES = [
  ["/terminos", "Términos y condiciones"],
  ["/privacidad", "Política de privacidad"],
];

const R = "{responsable}";
const C = "{correo}";

export const terminos = {
  slug: "terminos",
  titulo: "Términos y condiciones",
  descripcion: "Condiciones de uso de la plataforma J&J GYM: cuentas, planes, pagos, contenido y responsabilidades.",
  resumen: "Al crear una cuenta o usar J&J GYM aceptas estas condiciones. Léelas junto con la Política de privacidad.",
  secciones: [
    {
      id: "objeto",
      titulo: "1. Objeto y aceptación",
      parrafos: [
        `J&J GYM es una plataforma web, operada por ${R}, para organizar el entrenamiento personal y gestionar la actividad de los gimnasios asociados. Estos términos regulan su uso.`,
        "Al registrarte, iniciar sesión con Google o usar cualquier función de la plataforma, declaras que leíste y aceptas estos términos y la Política de privacidad. Si no estás de acuerdo, no uses la plataforma.",
      ],
    },
    {
      id: "cuentas",
      titulo: "2. Registro y cuenta",
      parrafos: ["Para usar la mayoría de funciones necesitas una cuenta. Al crearla te comprometes a:"],
      lista: [
        "Ser mayor de 18 años, o contar con la autorización de tu representante legal.",
        "Dar información verdadera y mantenerla actualizada.",
        "Guardar la confidencialidad de tu contraseña y avisarnos si sospechas un acceso no autorizado.",
        "Usar una sola cuenta personal, sin cederla ni compartirla.",
      ],
      cierre: "Eres responsable de la actividad que ocurra en tu cuenta. Por seguridad, la cuenta se bloquea temporalmente después de varios intentos fallidos de inicio de sesión.",
    },
    {
      id: "servicios",
      titulo: "3. Qué ofrece la plataforma",
      parrafos: ["Según tu plan y tu rol, J&J GYM permite:"],
      lista: [
        "Registrar entrenamientos, crear rutinas y consultar el historial.",
        "Llevar registros de nutrición, peso y progreso.",
        "Consultar el catálogo de ejercicios, incluidas las variantes sin equipo para entrenar en casa.",
        "Publicar y leer reseñas de los gimnasios asociados.",
        "A los administradores de sede: gestionar clientes, membresías, invitaciones, reseñas y reportes de sus sedes asignadas.",
      ],
      cierre: "Podemos agregar, cambiar o retirar funciones para mejorar el servicio. Si un cambio afecta un plan pagado vigente, te avisaremos con anticipación razonable.",
    },
    {
      id: "salud",
      titulo: "4. Salud y entrenamiento",
      parrafos: [
        "La información de J&J GYM (ejercicios, rutinas, referencias de proteína, calculadora de IMC y estadísticas) es orientativa y general. No es asesoría médica, nutricional ni de un entrenador certificado, ni reemplaza una valoración profesional.",
        "Antes de empezar o cambiar un plan de ejercicio o de alimentación, consulta a un profesional de la salud, en especial si tienes una lesión, una enfermedad, alergias alimentarias o estás en embarazo. Entrenas bajo tu propia responsabilidad: detente si sientes dolor, mareo o malestar.",
      ],
    },
    {
      id: "planes-pagos",
      titulo: "5. Planes, precios y pagos",
      parrafos: [
        "Los planes disponibles son el Plan Individual, para quienes entrenan por su cuenta, y el Plan Gimnasio, para administradores de sede. Los precios publicados en la página de inicio son de referencia; el importe final en pesos colombianos se muestra en el área de suscripciones antes de pagar.",
        "Los pagos los procesa Wompi, pasarela de pagos autorizada en Colombia, conforme a sus propios términos. J&J GYM no recibe ni guarda los datos de tu tarjeta o de tu cuenta bancaria.",
        "Cada plan cubre el periodo indicado al pagar (por ejemplo, un mes). No hay cobros automáticos: para continuar debes renovar el pago manualmente. Si no renuevas, el acceso a las funciones del plan termina al vencer el periodo, pero tus registros se conservan conforme a la Política de privacidad.",
        "Las membresías que un gimnasio asociado registre para sus clientes se rigen por las condiciones que ese gimnasio pacte con cada cliente.",
      ],
    },
    {
      id: "retracto",
      titulo: "6. Retracto, reversión y reembolsos",
      parrafos: [
        `En las compras hechas por medios electrónicos puedes ejercer el derecho de retracto dentro de los cinco (5) días hábiles siguientes al pago, conforme al artículo 47 de la Ley 1480 de 2011, siempre que no hayas empezado a usar las funciones del plan. También puedes solicitar la reversión del pago en los casos del artículo 51 de la misma ley (fraude, operación no solicitada, o servicio no prestado o distinto del ofrecido).`,
        `Para solicitarlo escribe a ${C} indicando tu correo de registro, la fecha del pago y su referencia. Responderemos dentro de los plazos legales.`,
      ],
    },
    {
      id: "uso-aceptable",
      titulo: "7. Uso aceptable",
      parrafos: ["No está permitido:"],
      lista: [
        "Publicar reseñas falsas, ofensivas, discriminatorias o con datos personales de terceros.",
        "Suplantar a otra persona o a un gimnasio.",
        "Intentar acceder a cuentas, sedes o datos que no te corresponden, o vulnerar la seguridad de la plataforma.",
        "Usar bots, extraer datos de forma masiva o sobrecargar el servicio.",
        "Usar la plataforma para fines ilegales.",
      ],
      cierre: "Si incumples estas reglas podemos retirar el contenido, suspender o cerrar la cuenta, sin perjuicio de las acciones legales que correspondan.",
    },
    {
      id: "contenido",
      titulo: "8. Reseñas y contenido de los usuarios",
      parrafos: [
        "Las reseñas que publiques son tu opinión y eres responsable de ellas. Al publicarlas nos autorizas a mostrarlas en la plataforma, sin tu nombre. Los administradores de la sede reseñada pueden responderlas, y cualquier usuario puede denunciarlas.",
        "Moderamos las reseñas denunciadas y podemos ocultar o retirar las que incumplan estos términos. Puedes eliminar tus propias reseñas en cualquier momento.",
      ],
    },
    {
      id: "gimnasios",
      titulo: "9. Gimnasios asociados y administradores",
      parrafos: [
        "Los gimnasios asociados son responsables de sus instalaciones, su personal, sus membresías y la atención a sus clientes. J&J GYM solo es la herramienta tecnológica que usan para gestionarlo.",
        "Si te vinculas a una sede, por invitación o desde su enlace de acceso, sus administradores podrán ver tu nombre, tu correo y la información de tu membresía, como se explica en la Política de privacidad.",
        "Los administradores de sede se comprometen a usar los datos de sus clientes solo para gestionar el gimnasio, a mantenerlos confidenciales y a cumplir la normativa de protección de datos.",
      ],
    },
    {
      id: "propiedad",
      titulo: "10. Propiedad intelectual",
      parrafos: [
        `El software, el diseño, la marca J&J GYM, los textos y las imágenes de la plataforma pertenecen a ${R} o a sus licenciantes. Puedes usarlos solo para usar el servicio; no está permitido copiarlos, modificarlos ni distribuirlos sin autorización.`,
        "Tus registros de entrenamiento, nutrición y progreso son tuyos.",
      ],
    },
    {
      id: "responsabilidad",
      titulo: "11. Disponibilidad y responsabilidad",
      parrafos: [
        "Trabajamos para que la plataforma esté disponible y funcione bien, pero puede haber interrupciones por mantenimiento, fallas técnicas o servicios de terceros. Te avisaremos de los mantenimientos programados cuando sea posible.",
        "En la medida en que la ley lo permita, J&J GYM no responde por lesiones derivadas de la práctica de ejercicio, por decisiones tomadas solo con base en la información orientativa de la plataforma, ni por lo que ocurra en las instalaciones de los gimnasios asociados. Nada de esto limita los derechos que te reconoce el Estatuto del Consumidor.",
      ],
    },
    {
      id: "terminacion",
      titulo: "12. Terminación",
      parrafos: [
        `Puedes dejar de usar la plataforma cuando quieras y pedir la eliminación de tu cuenta escribiendo a ${C}. Podemos suspender o cerrar cuentas que incumplan estos términos.`,
      ],
    },
    {
      id: "cambios",
      titulo: "13. Cambios a estos términos",
      parrafos: [
        "Podemos actualizar estos términos. La fecha de la última actualización aparece al inicio de esta página. Si el cambio es importante te avisaremos por correo o dentro de la plataforma antes de que entre en vigor. Si sigues usando J&J GYM después de esa fecha, se entiende que aceptas la nueva versión.",
      ],
    },
    {
      id: "ley",
      titulo: "14. Ley aplicable y contacto",
      parrafos: [
        "Estos términos se rigen por las leyes de la República de Colombia. Antes de acudir a las autoridades competentes, incluida la Superintendencia de Industria y Comercio, te invitamos a escribirnos para buscar una solución directa.",
        `Contacto: ${R}, ${"{domicilio}"}. Correo: ${C}.`,
      ],
    },
  ],
};

export const privacidad = {
  slug: "privacidad",
  titulo: "Política de tratamiento de datos personales",
  descripcion: "Cómo J&J GYM recoge, usa, protege y comparte tus datos personales, y cómo ejercer tus derechos según la Ley 1581 de 2012.",
  resumen: "Esta política cumple la Ley 1581 de 2012 y el Decreto 1074 de 2015. Explica qué datos tratamos, para qué, con quién los compartimos y cómo ejercer tus derechos.",
  secciones: [
    {
      id: "responsable",
      titulo: "1. Responsable del tratamiento",
      parrafos: [
        `El responsable del tratamiento de tus datos personales es ${R}, identificado con ${"{identificacion}"}, con domicilio en ${"{domicilio}"}. Correo de contacto: ${C}.`,
      ],
    },
    {
      id: "datos",
      titulo: "2. Datos que tratamos",
      parrafos: ["Según cómo uses la plataforma, tratamos estos datos:"],
      lista: [
        "Identificación y contacto: nombres, apellidos y correo electrónico.",
        "Cuenta y seguridad: contraseña cifrada (nunca la guardamos en texto plano), método de acceso (correo o Google), códigos de verificación, intentos fallidos de inicio de sesión y fecha de registro.",
        "Entrenamiento: rutinas, entrenamientos, series, repeticiones, cargas e historial.",
        "Salud y nutrición: altura, peso, año de nacimiento, nivel de actividad, objetivo, preferencias alimentarias, alergias, registros de alimentos y proteína, y vasos de agua.",
        "Gimnasio: sede a la que perteneces, membresía, vigencia e invitaciones.",
        "Reseñas: calificaciones, comentarios, votos, respuestas y denuncias.",
        "Pagos: plan, importe, estado y referencia de la transacción. No recibimos los datos de tu tarjeta ni de tu cuenta bancaria: los trata directamente Wompi.",
        "Técnicos: cookies de sesión y la información que Google reCAPTCHA usa para distinguir personas de bots.",
      ],
    },
    {
      id: "sensibles",
      titulo: "3. Datos sensibles",
      parrafos: [
        "Los datos de salud (peso, altura, alergias y hábitos de alimentación) son datos sensibles según el artículo 5 de la Ley 1581 de 2012. Darlos es opcional: no estás obligado a registrarlos y puedes usar la plataforma sin ellos, aunque algunas funciones de nutrición y progreso no estarán disponibles.",
        "Si decides registrarlos, nos autorizas de forma expresa a tratarlos solo para mostrarte tu progreso y referencias de nutrición. No los usamos para publicidad ni los vendemos.",
      ],
    },
    {
      id: "menores",
      titulo: "4. Menores de edad",
      parrafos: [
        "La plataforma está dirigida a mayores de 18 años. Si eres menor de edad, solo puedes usarla con la autorización de tu representante legal. Si detectamos datos de un menor sin esa autorización, los eliminaremos.",
      ],
    },
    {
      id: "finalidades",
      titulo: "5. Para qué usamos tus datos",
      lista: [
        "Crear y administrar tu cuenta, verificar tu correo y recuperar tu contraseña.",
        "Prestar las funciones de entrenamiento, nutrición, progreso y catálogo.",
        "Gestionar tu vinculación con un gimnasio asociado y tu membresía.",
        "Procesar y verificar pagos y suscripciones.",
        "Publicar y moderar reseñas.",
        "Proteger la plataforma: prevenir fraude y accesos no autorizados.",
        "Enviarte correos sobre tu cuenta (códigos, avisos de seguridad y de vencimiento). No enviamos publicidad sin tu autorización previa.",
        "Elaborar estadísticas y reportes; los que usamos para mejorar el servicio son agregados y no te identifican.",
        "Cumplir obligaciones legales y atender requerimientos de autoridades.",
      ],
    },
    {
      id: "compartir",
      titulo: "6. Con quién compartimos tus datos",
      parrafos: [
        "No vendemos tus datos. Los compartimos solo en estos casos:",
      ],
      lista: [
        "Con el gimnasio al que te vinculas: sus administradores ven tu nombre, tu correo y el estado y la vigencia de tu membresía en esa sede, para gestionar tu servicio. No ven tus datos de salud ni de nutrición.",
        "Con otros usuarios: tus reseñas se muestran sin tu nombre. Solo el equipo de moderación de J&J GYM puede ver quién escribió cada una.",
        "Con proveedores (encargados del tratamiento) que nos ayudan a prestar el servicio, bajo acuerdos de confidencialidad y seguridad: Vercel y Render (alojamiento de la aplicación), Neon (base de datos), Wompi (pagos), Google (inicio de sesión con Google y reCAPTCHA), Resend (envío de correos) y Cloudinary (imágenes del catálogo).",
        "Con autoridades, cuando una ley o una orden judicial lo exija.",
      ],
    },
    {
      id: "transferencia",
      titulo: "7. Transferencia y transmisión internacional",
      parrafos: [
        "Algunos de esos proveedores almacenan o procesan los datos en servidores fuera de Colombia, por ejemplo en Estados Unidos. Al aceptar esta política autorizas esa transmisión, que hacemos solo con proveedores que ofrecen niveles adecuados de protección, conforme al artículo 26 de la Ley 1581 de 2012.",
      ],
    },
    {
      id: "cookies",
      titulo: "8. Cookies",
      parrafos: [
        "Usamos cookies estrictamente necesarias para mantener tu sesión iniciada de forma segura y para completar el inicio de sesión con Google. No usamos cookies de publicidad. Google reCAPTCHA puede usar sus propias cookies para proteger los formularios contra bots, según la política de privacidad de Google.",
      ],
    },
    {
      id: "derechos",
      titulo: "9. Tus derechos",
      parrafos: ["Como titular de los datos tienes derecho a:"],
      lista: [
        "Conocer, actualizar y rectificar tus datos.",
        "Pedir prueba de la autorización que nos diste.",
        "Saber qué uso le hemos dado a tus datos.",
        "Revocar la autorización o pedir que eliminemos tus datos, cuando no exista un deber legal o contractual de conservarlos.",
        "Acceder gratuitamente a tus datos.",
        "Presentar quejas ante la Superintendencia de Industria y Comercio, después de haber agotado el trámite de consulta o reclamo con nosotros.",
      ],
      cierre: "Puedes actualizar varios de tus datos directamente desde la plataforma y eliminar tus entrenamientos, rutinas, registros de nutrición y reseñas.",
    },
    {
      id: "procedimiento",
      titulo: "10. Cómo ejercer tus derechos",
      parrafos: [
        `Escribe a ${C} desde el correo de tu cuenta, indicando tu nombre, lo que solicitas y, si aplica, los documentos que lo soporten.`,
      ],
      lista: [
        "Consultas: las respondemos en máximo diez (10) días hábiles desde su recibo, prorrogables por cinco (5) días hábiles más si te avisamos el motivo.",
        "Reclamos (corrección, actualización, supresión o revocatoria): los respondemos en máximo quince (15) días hábiles, prorrogables por ocho (8) días hábiles más si te avisamos el motivo. Si el reclamo está incompleto, te pediremos completarlo dentro de los cinco (5) días siguientes.",
      ],
    },
    {
      id: "conservacion",
      titulo: "11. Conservación y seguridad",
      parrafos: [
        "Conservamos tus datos mientras tengas una cuenta activa y, después, durante el tiempo necesario para cumplir obligaciones legales, contables o de atención de reclamos. Al eliminar tu cuenta se borran tus registros de entrenamiento, nutrición y progreso.",
        "Aplicamos medidas técnicas y organizativas para proteger tus datos: contraseñas cifradas, conexiones seguras (HTTPS), cookies de sesión protegidas, límites de intentos de acceso y permisos según el rol de cada usuario.",
      ],
    },
    {
      id: "vigencia",
      titulo: "12. Vigencia y cambios",
      parrafos: [
        "Esta política rige desde la fecha de actualización que aparece al inicio de esta página. Si hacemos cambios importantes, te avisaremos por correo o dentro de la plataforma antes de aplicarlos y, si cambian las finalidades del tratamiento, te pediremos de nuevo tu autorización.",
      ],
    },
  ],
};

export const DOCUMENTOS = { terminos, privacidad };

// Reemplaza los marcadores {responsable}, {correo}, {identificacion} y
// {domicilio} por los datos de RESPONSABLE, o por «[Por completar: …]».
const ETIQUETAS = {
  responsable: ["nombre", "razón social o nombre del responsable"],
  correo: ["correo", "correo de contacto"],
  identificacion: ["identificacion", "NIT o documento"],
  domicilio: ["domicilio", "domicilio"],
};

export function completarTexto(texto, responsable = RESPONSABLE) {
  return texto.replace(/\{(responsable|correo|identificacion|domicilio)\}/g, (_, marcador) => {
    const [campo, etiqueta] = ETIQUETAS[marcador];
    return responsable[campo] || `[Por completar: ${etiqueta}]`;
  });
}

export function camposPendientes(responsable = RESPONSABLE) {
  return Object.values(ETIQUETAS).filter(([campo]) => !responsable[campo]).map(([, etiqueta]) => etiqueta);
}

export function formatearFecha(fecha = ACTUALIZADO) {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(anio, mes - 1, dia)));
}
